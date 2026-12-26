/* ============================================================
   SIMPRO -- simpro-cutting-kartu.js (16 Des 2026; keputusan Femri: "Opsi A, lanjut bangun")
   Rupa baru halaman Cutting per roll: satu kartu per roll. Roll yang belum selesai paling atas, tinggal diketuk; kartunya berisi semua marker,
   orang mengisi lapis di marker yang dipakai. Beberapa roll dikumpulkan di "Belum disimpan" lalu disimpan sekali.

   PEMBAGIAN KERJA. Yang menghitung, memeriksa, mengirim, mengingat draf, dan mengunci tab kembar tetap simpro-cutting.js: satu baris CR.baris masih
   satu marker x lapis = satu kiriman simpanCuttingRoll, kunci kirimannya sama, drafnya sama (cr_draf_v1). Berkas ini hanya menggambar, dan
   menerjemahkan kartu <-> baris: kartu = baris-baris bernomor roll dan bertanggal sama. Berkas ini dimuat SEBELUM simpro-cutting.js (yang itu langsung
   mulai begitu dibaca) dan dipanggil lewat cuAktif_, cuPasang_, cuForm_, cuLaporan_, cuUtuh_, cuPo_, cuDaftar_, cuMuat_, cuPesan_, cuWarna_; semuanya
   dijaga typeof, jadi tanpa berkas ini halamannya jatuh ke tampilan lama. "Tampilan lama (tabel)" dibuka dari kaki halaman, diingat per perangkat (cu_rupa).

   PERABOT. Mesin lama membaca tanggal, kode kain, catatan, dan tombol simpan dari kotaknya di layar. Di rupa baru kotak-kotak itu tetap ada di #cr-form yang
   disembunyikan (perabot_), isinya disalin dari kotak yang terlihat. Jangan dihapus: draf berhenti ditulis tanpa #cr-isian-body.

   TANGGAL tiap baris selalu dibekukan (bekukan_). Di tabel lama tanggal kosong = ikut baris di atasnya; di kartu tidak ada "atas", dan menghapus satu kartu
   akan memindahkan hari kartu sesudahnya.

   Semua nama di dalam IIFE; kelas dan id berawalan cu-.
   ============================================================ */
(function () {
"use strict";
const K_RUPA = "cu_rupa", K_WARNA = "cu_warna_v1", K_ORDER = "cu_order_v1", K_KARTU = "cu_kartu_v1", UMUR = 14 * 864e5;
const WAJAR = 3, PERIKSA = 7;   // ambang selisih per roll (%), sama dengan laporan cutting (marker-gelaran.gs)
const RINGKAS = 6;              // baris yang tampil sebelum "Tampilkan semua"; juga batas marker sebelum dilipat
const e = s => String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const rb = n => Number(n).toLocaleString("id-ID", { maximumFractionDigits: 2 }), r1 = n => Number(n).toLocaleString("id-ID", { maximumFractionDigits: 1 }), r2 = x => Math.round((Number(x) + Number.EPSILON) * 100) / 100;
const mnt = v => { const b = r2(v); return (b < 0 ? "−" : "") + rb(Math.abs(b)); }, sum = a => a.reduce((x, y) => x + (Number(y) || 0), 0), nb = t => String(t).replace(/ /g, "\u00a0");
const tg = (iso, hari) => { const a = String(iso || "").slice(0, 10).split("-").map(Number); if (a.length !== 3 || !a[0]) return ""; const d = new Date(a[0], a[1] - 1, a[2]); return (hari ? ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"][d.getDay()] + ", " : "") + d.getDate() + " " + ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"][d.getMonth()] + (d.getFullYear() === new Date().getFullYear() ? "" : " " + d.getFullYear()); };
const P = { cari: ["M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14", "M20 20l-4-4"], kanan: ["M9 6l6 6l-6 6"], tutup: ["M6 6l12 12", "M18 6L6 18"], tambah: ["M12 5v14", "M5 12h14"], lain: ["M5 12v.01", "M12 12v.01", "M19 12v.01"],
  cetak: ["M7 9V4h10v5", "M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2", "M7 14h10v6H7z"] };
const ik = (n, u = 18, w = 2) => `<svg aria-hidden="true" width="${u}" height="${u}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${P[n].map(d => `<path d="${d}"/>`).join("")}</svg>`;
const $ = s => document.querySelector(s), L = () => innerWidth >= 1000;
const ingat = { baca: k => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v && typeof v === "object" ? v : null; } catch (x) { return null; } }, tulis: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (x) { /* penyimpanan ditolak: hanya ingatannya yang hilang */ } } };

/* S.k = kartu yang terbuka: { j: "roll" | "rinci" | "ukur" | "tempel" | "utuh", id, ... }. Untuk "roll": d = isian kartunya. */
const S = { pilih: false, cari: "", menu: false, fil: "semua", penuh: false, bukaPenuh: false, kode: false, k: null, galat: "", salah: false, kemajuan: "", galatMuat: "", daftarSiap: false, rgSemua: false, susul: null };
let nomor = 0;

/* ---------- satuan, marker, roll ---------- */
const kg = () => crKg_(), sat = () => kg() ? "kg" : "yd", grup = () => crGrupAktif_(), roll = () => (grup() || {}).roll || [];
const A = (r, nama) => r[nama + (kg() ? "Kg" : "Yd")], selesai = r => r.status === "Selesai", terbukaKah = r => r.status === "Dipakai" || r.status === "Belum dipakai";
const tinggalRoll = r => r2((A(r, "kirim") || 0) - (A(r, "aktual") || 0));
const tanda = (sel, pj) => { const p = pj > 0 ? Math.abs(sel) / pj * 100 : 0; return { p, k: p <= WAJAR ? "" : p <= PERIKSA ? "kun" : "red" }; };
const per = m => Number(m.panjangMarker) + Number(m.allowancePerLapis || 0);   // meter per lapis
/** Nama pendek ("Rasio 1" dari "Rasio 1 - S M L XL") hanya kalau tidak ada marker lain berawalan sama; kode kembar tetap diberi pembedanya. */
function nmPendek(id) {
  const n = String(crNamaMarker_(id) || ""), p = n.split(" - ")[0], b = crPakaiBeda_(id);
  const kembar = p !== n && ((CR.konteks && CR.konteks.marker) || []).some(m => m.idMarker !== id && String(m.kodeMarker || "").split(" - ")[0] === p && String(m.kodeMarker || "") !== n);
  return (kembar ? n : p) + (b ? " (" + b + ")" : "");
}
const pakaiTeks = q => q.map(x => { const n = nmPendek(x.idMarker), k = nb(` × ${x.lapis}`); return n.length > 18 ? n + k : nb(n + k); }).join(", ");   // nama panjang boleh turun baris, jumlah lapisnya tidak lepas dari namanya
function markerKartu() {   // yang masih perlu digelar dulu, terpanjang di atas; tanpa rencana: urutan PO, dan kalau banyak, yang sudah pernah dipakai didahulukan
  const M = crMarkerCocok_(), B = rencana().flatMap(r => r.baris);
  if (B.some(b => b.rencana !== null)) { const g = m => { const b = B.find(x => x.m.idMarker === m.idMarker); return b && b.sisa > 0 ? 0 : b && b.rencana !== null || Number(m.rencanaLapis) > 0 ? 2 : 1; }; return M.map((m, i) => ({ m, i, g: g(m) })).sort((a, b) => a.g - b.g || (a.g ? 0 : per(b.m) - per(a.m)) || a.i - b.i).map(x => x.m); }
  if (M.length <= RINGKAS) return M;
  const n = {}; roll().concat({ pemakaian: ((grup() || {}).endCut || {}).gelaran || [] }).forEach(r => (r.pemakaian || []).forEach(x => { n[x.idMarker] = 1; }));
  return M.filter(m => n[m.idMarker]).concat(M.filter(m => !n[m.idMarker]));
}

/* ---------- rencana gelar (26 Des 2026; hitungannya di simpro-gelar.js, dipakai juga oleh lembar gelar dan kartu marker) ----------
 * Tanpa berkas itu, dengan gs lama, atau untuk order yang markernya tidak punya rencana lapis, semua di sini kosong dan layarnya seperti semula. */
let rgIngat = null;
/** Isian yang belum disimpan dihitung sudah digelar, supaya dua roll berturut-turut tidak disarankan menghabiskan lapis yang sama. kecuali = uid baris milik
 *  kartu yang sedang dibuka. S.susul = yang baru tersimpan, dipakai sampai data server yang memuatnya tiba: tanpa itu sisanya sempat kembali ke angka lama. */
function rencana(kecuali) {
  const kw = crKwAktif_(), d = CR.konteks; if (!kw || !d || typeof grRencana_ !== "function") return [];
  const T = {}, a = new Set(kecuali || []), u = S.susul && S.susul.d === d && S.susul.kw === CR.kw ? S.susul.b : [];
  CR.baris.filter(b => !a.has(b.uid)).concat(u).forEach(b => { const n = String(b.lapis).trim(); if (b.idMarker && /^\d+$/.test(n) && Number(n)) T[b.idMarker] = (T[b.idMarker] || 0) + Number(n); });
  const k = CR.kw + JSON.stringify(T); if (!rgIngat || rgIngat.d !== d || rgIngat.k !== k) rgIngat = { d, k, R: grRencana_(d, kw.kain, kw.warna, T) }; return rgIngat.R;
}
const rgDi = (id, asal) => rencana(asal).flatMap(r => r.baris).find(b => b.m.idMarker === id && b.rencana !== null) || null;
/** Lapis yang sudah diketik di kartu ini, per marker. */
const lapKartu = d => { const o = {}; d.lap.forEach(x => { const n = String(x.l).trim(); if (x.m && /^\d+$/.test(n) && Number(n)) o[x.m] = (o[x.m] || 0) + Number(n); }); return o; };
const susunT = q => crSizeKolom_(q).map(z => nb(e(z) + (Number(q[z]) > 1 ? "×" + q[z] : ""))).join(" ");
const kainRg = m => rb(Math.round((kg() ? m : m / CR_YD) * 10) / 10);   // roll timbangan: panjangnya tetap disebut dalam meter, beratnya baru diketahui dari gramasi
const hasilRg = r => { const t = grBedaTeks_(r.beda, crSizeKolom_(Object.assign({}, r.order, r.jadi))); return r.tanpa ? `${r.tanpa} marker belum punya rencana lapis, jadi belum bisa dicocokkan dengan order.` : t ? `Kalau sesuai rencana jadi ${rb(r.pcs)} pcs dari ${rb(r.pcsOrder)} pcs order: ${e(t)}.` : `Kalau sesuai rencana jadi ${rb(r.pcs)} pcs, pas dengan order.`; };
const tLembar = () => { const k = crKwAktif_() || {}; return "/p/cetak.html?jenis=rencanagelar&id=" + encodeURIComponent(CR.po) + "&kw=" + encodeURIComponent(k.kain + "|" + k.warna); };
/** -> [kartunya, kalimat pengganti kalau markernya ada tapi belum satu pun direncanakan]. */
function kartuRencana() {
  const R = rencana(), n = sum(R.map(r => r.lapis)); if (!R.length) return ["", ""];
  if (!n) return ["", `<p class="cu-tps cu-luar">Marker di sini belum punya rencana lapis. ${keluar("Isi di marker", tMarker(), "cu-tt cr-marker-btn")} supaya terlihat mana yang masih kurang.</p>`];
  const B = R.flatMap(r => r.baris), P = B.filter(b => b.rencana !== null), sisa = P.filter(b => b.sisa > 0), lebih = P.filter(b => b.sisa < 0).length, tabel = tata() === "sisi" && 582 + 48 * Math.max(...R.map(r => crSizeKolom_(Object.assign({}, r.order, r.jadi)).length)) <= (($("#cu-app") || {}).clientWidth || innerWidth - 40) - 406, st = kg() ? "m" : "yd";
  const kep = `<div class="cu-kj"><h2>Rencana gelar</h2><span>${rb(sum(R.map(r => r.sudah)))} dari ${rb(n)} lapis</span></div>`;
  if (!sisa.length && !S.rgSemua) return [`<div class="cu-kartu cu-rgk">${kep}<p class="cu-tps">Semua marker sudah cukup menurut rencana${lebih ? `, ${lebih} di antaranya lebih` : ""}.</p><button type="button" class="cu-lagi" data-cu="rg">Lihat ${B.length} marker</button></div>`, ""];
  const kata = b => b.rencana === null ? "<small>tanpa rencana</small>" : b.sisa > 0 ? `${rb(b.sisa)} <small>lapis lagi</small>` : b.sisa < 0 ? `<span class="cu-kun">lebih ${rb(-b.sisa)}</span>` : "<small>selesai</small>";
  const brs = b => `<div class="cu-rg"><b>${e(nmPendek(b.m.idMarker))}</b><span class="cu-rgn">${kata(b)}</span><small>${susunT(b.m.susunanSize)}, ${nb(rb(per(b.m)) + " m")}</small><small>${b.rencana === null ? (b.sudah ? `sudah ${rb(b.sudah)}` : "") : `${rb(b.sudah)} dari ${rb(b.rencana)}`}</small></div>`;
  const daftar = r => { const a = r.baris.filter(b => b.rencana === null || b.sisa), t = S.rgSemua ? r.baris : a.slice(0, RINGKAS), h = r.baris.length - t.length; return t.map(brs).join("") + (h || S.rgSemua && r.baris.length > Math.min(a.length, RINGKAS) ? `<button type="button" class="cu-lagi" data-cu="rg">${!h ? "Ringkas" : a.length <= RINGKAS ? `${h} marker selesai` : `Tampilkan ${h} marker lain`}</button>` : ""); };
  const kisi = r => {
    const semua = Object.assign({}, r.order, r.jadi); r.baris.forEach(b => Object.entries(b.m.susunanSize || {}).forEach(([z, q]) => { if (Number(q) && !semua[z]) semua[z] = 1; }));
    const Z = crSizeKolom_(semua), sz = (o, k) => Z.map(z => `<td class="cu-an ${k && r.beda[z] && !r.tanpa ? "cu-kun" : ""}">${o[z] ? rb(o[z]) : ""}</td>`).join(""), w = (t, x) => `<th class="cu-an" style="width:${x}px">${t}</th>`;
    return `<table><thead><tr><th>Marker</th>${Z.map(z => w(e(z), 48)).join("")}${w("Pcs", 60)}${w("Panjang", 78)}${w("Kain", 92)}${w("Rencana", 78)}${w("Sudah", 66)}${w("Lagi", 78)}</tr></thead><tbody>${r.baris.map(b => `<tr class="${b.rencana !== null && !b.sisa ? "cu-rgs" : ""}"><td class="cu-mkr">${e(nmPendek(b.m.idMarker))}</td>${sz(b.m.susunanSize || {})}<td class="cu-an">${rb(b.m.pcsPerLapis)}</td><td class="cu-an">${rb(per(b.m))} <small>m</small></td><td class="cu-an">${b.rencana ? kainRg(per(b.m) * b.rencana) + ` <small>${st}</small>` : ""}</td><td class="cu-an">${b.rencana === null ? "<small>belum ada</small>" : rb(b.rencana)}</td><td class="cu-an">${b.sudah ? rb(b.sudah) : ""}</td><td class="cu-an">${b.rencana === null ? "" : b.sisa > 0 ? `<b>${rb(b.sisa)}</b>` : b.sisa < 0 ? `<span class="cu-kun">lebih ${rb(-b.sisa)}</span>` : "<small>selesai</small>"}</td></tr>`).join("")}</tbody><tfoot>
      <tr><td>Jadi</td>${sz(r.jadi, true)}<td class="cu-an">${rb(r.pcs)}</td><td></td><td class="cu-an">${kainRg(r.meter)} <small>${st}</small></td><td class="cu-an">${rb(r.lapis)}</td><td class="cu-an">${rb(sum(r.baris.map(b => b.sudah)))}</td><td class="cu-an">${rb(sum(r.baris.map(b => Math.max(0, b.sisa)))) }</td></tr>
      <tr class="cu-rgo"><td>Order</td>${sz(r.order)}<td class="cu-an">${rb(r.pcsOrder)}</td><td colspan="5"></td></tr></tfoot></table>`; };
  const satu = r => (R.length > 1 ? `<div class="cu-g cu-rgg"><b>${e(r.nama + (r.panel ? ", panel " + r.panel : ""))}</b><span>${rb(r.sudah)} dari ${rb(r.lapis)}</span></div>` : "") + (tabel ? kisi(r) : daftar(r)) + `<p class="cu-tps">${hasilRg(r)}</p>`;
  return [`<div class="cu-kartu cu-rgk ${tabel ? "cu-tbl" : ""}">${kep}${R.map(satu).join("")}<div class="cu-kkt cu-kkd"><span>${sisa.length ? `Masih perlu ${rb(sum(sisa.map(b => b.sisa)))} lapis, ${kainRg(sum(sisa.map(b => b.sisa * per(b.m))))} ${st}` : `<button type="button" class="cu-tt" data-cu="rg">Ringkas</button>`}</span>${keluar("Cetak lembar gelar", tLembar(), "cu-tt")}</div></div>`, ""];
}

/* ---------- kartu <-> baris mesin lama ---------- */
const kartuBaru = o => Object.assign({ no: "", no0: "", pj: "", lot: "", sls: null, sisa: "", ec: false, tgl: crHariIni_(), tglMentah: "", btg: false, semua: false, tetap: false, asal: null, lap: markerKartu().map(m => ({ m: m.idMarker, l: "" })) }, o);
const cariRoll = no => roll().find(r => crNorm_(r.noRoll) === crNorm_(no)) || null;
/** Pesan mesin lama menyebut nomor baris tabel; di kartu tidak ada baris. */
const KATA = [[/^Panjang roll \(yd\) wajib di baris pertama roll (.*)\.$/, "Isi panjang roll $1 dalam yard."], [/^Berat roll \(kg\) wajib di baris pertama roll (.*)\.$/, "Isi berat roll $1 dalam kg."], [/^Roll (.*) sudah ditandai selesai di baris \d+.*$/, "Roll $1 sudah ditandai selesai di isian lain yang belum disimpan."],
  [/^Tanggal mundur: baris sebelumnya roll (.*) bertanggal (.*)\.$/, "Tanggalnya lebih awal daripada potongan roll $1 sebelumnya ($2)."], [/^No roll wajib.*$/, "Isi dulu nomor roll, seperti tulisan di labelnya."], [/^Lapis harus.*$/, "Lapis harus angka bulat di atas 0."], [/^Pilih marker\.$/, "Pilih dulu markernya."],
  [/^Sisa harus angka METER.*$/, "Isi sisanya dalam meter, atau 0 kalau tidak bersisa."], [/^Sisa harus angka KG.*$/, "Isi sisanya dalam kg, atau 0 kalau tidak bersisa."], [/^Roll (.*) sudah selesai di neraca.*$/, "Roll $1 sudah selesai. Sisanya dicatat sebagai End cut."], [/^Roll (.*) ada di tabel gelaran.*$/, "Roll $1 sudah ada di isian yang belum disimpan."]];
const kata = t => { const k = KATA.find(x => x[0].test(t)); return (k ? t.replace(k[0], k[1]) : String(t)).replace(/ -- /g, ". "); };
const pakaiR = r => (kg() ? r.kg : r.yd) || 0;

/** Ringkasan sekelompok baris (hasil crResolusi_) milik satu kartu. */
function ringkas(R) {
  const o = { yd: 0, pcs: 0, sz: {}, q: [], galat: "", awas: "", pesan: "", ragu: false, pj: 0 };
  R.forEach(r => {
    o.yd = r2(o.yd + pakaiR(r)); o.pcs += r.pcs || 0; if (r.panjangRoll) o.pj = r.panjangRoll; if (r.perkiraanSisa !== undefined) o.tinggal = r.perkiraanSisa; if (r.sisa !== undefined) o.sisa = kg() ? r.sisa : r2(r.sisa / CR_YD);
    if (r.m && r.lapis) { o.q.push({ idMarker: r.m.idMarker, lapis: r.lapis }); Object.entries(r.m.susunanSize || {}).forEach(([s, n]) => { const x = (Number(n) || 0) * r.lapis; if (x) o.sz[s] = (o.sz[s] || 0) + x; }); }
    if (r.galat.length && !o.galat) o.galat = kata(r.galat[0]); if (r.awas.length && !o.awas) o.awas = kata(r.awas[0]);
    if (crDrafRagu_(r.b)) o.ragu = true; if (r.b.status === "tunda") o.pesan = o.pesan || "Ditunda, karena potongan pertama roll ini belum tersimpan."; if (r.b.status === "gagal" && !crDrafRagu_(r.b)) o.pesan = kata(r.b.pesan);
  });
  if (o.sisa !== undefined && o.tinggal !== undefined) { o.sel = r2(o.sisa - o.tinggal); o.t = tanda(o.sel, o.pj); }
  return o;
}
/** Isian yang belum disimpan, dikelompokkan per kartu. */
function tunggu() {
  const out = [], peta = {};
  crResolusi_().forEach(r => {
    if (r.ok || r.kosong) return; const b = r.b, no = String(b.noRoll).trim(), ec = crEndCut_(no), k = (ec ? "ec" : no ? "r" + crNorm_(no) : "?" + b.uid) + "|" + (b.tglMentah ? "?" + b.uid : r.tanggal);
    if (!peta[k]) { peta[k] = { id: String(b.uid), ec, no: ec ? "" : no, tgl: r.tanggal, R: [] }; out.push(peta[k]); } peta[k].R.push(r);
  });
  out.forEach(k => { k.o = ringkas(k.R); }); return out;
}
const namaK = k => k.ec ? "End cut" : k.no ? "Roll " + k.no : "Roll tanpa nomor";
function kartuDari(k) {
  const B = k.R.map(r => r.b), d = kartuBaru({ no: k.no, no0: k.no, ec: k.ec, tgl: k.tgl || "", asal: B.map(b => b.uid), sls: false }), ada = id => d.lap.some(x => x.m === id);
  B.forEach(b => {
    const x = b.idMarker ? d.lap.find(y => y.m === b.idMarker && !y.uid && !y.pilih) : null;
    if (x) { x.uid = b.uid; x.l = String(b.lapis); } else d.lap.push({ uid: b.uid, m: ada(b.idMarker) ? b.idMarker : "", l: String(b.lapis), pilih: true });   // marker kosong, sudah dibatalkan, atau dipakai dua kali di roll ini
    if (!d.pj) d.pj = String(b.panjang).trim(); if (!d.lot) d.lot = b.lot; if (String(b.sisa).trim()) { d.sisa = String(b.sisa).trim(); d.sls = true; } if (b.tglMentah) { d.tglMentah = b.tglMentah; d.tgl = ""; d.btg = true; }
  });
  return d;
}
/** Kartu -> isi baris. Panjang (dan lot) di baris pertama, sisa di baris terakhir. Baris lama didahulukan menurut urutannya: sidik kirimannya ikut letak. */
function barisDari(d) {
  const asal = d.asal || [], urut = x => { const i = asal.indexOf(x.uid); return i < 0 ? 999 : i; }, isi = d.lap.map((x, i) => ({ x, i })).filter(z => String(z.x.l).trim()).sort((a, b) => urut(a.x) - urut(b.x) || a.i - b.i).map(z => z.x), no = d.ec ? "End cut" : String(d.no).trim();
  return isi.map((x, i, Z) => { const b = x.uid ? CR.baris.find(y => y.uid === x.uid) : null, samaNo = b && (d.ec ? crEndCut_(b.noRoll) : crNorm_(b.noRoll) === crNorm_(no)), samaPj = b && i && String(b.panjang).trim() && crParse_(b.panjang) === crParse_(d.pj);
    return { uid: b ? b.uid : null, tanggal: d.tgl, tglMentah: d.tgl ? "" : d.tglMentah, noRoll: samaNo ? b.noRoll : no, panjang: d.ec ? "" : i === 0 ? String(d.pj).trim() : samaPj ? b.panjang : "", idMarker: x.m, lapis: String(x.l).trim(), sisa: !d.ec && d.sls && i === Z.length - 1 ? String(d.sisa).trim() : "", lot: d.ec || i ? "" : d.lot }; });
}
/** Baris mesin lama dengan isi kartu ini di tempatnya. */
function sisipkan(d, baru) { const a = new Set(d.asal || []), p = CR.baris.findIndex(b => a.has(b.uid)), n = p < 0 ? CR.baris.length : p, bukan = b => !a.has(b.uid); return CR.baris.slice(0, n).filter(bukan).concat(baru, CR.baris.slice(n).filter(bukan)); }
function cuTerapkan_(d) {
  CR.baris = sisipkan(d, barisDari(d).map(x => { const b = x.uid ? CR.baris.find(y => y.uid === x.uid) : null; delete x.uid; if (!b) return crBarisBaru_(x); if (Object.keys(x).some(f => String(b[f] || "") !== String(x[f] || ""))) Object.assign(b, x, { status: "", pesan: "" }); return b; }));   // baris "mungkin sudah tercatat" yang tidak berubah tetap membawa tandanya
}

/** Hitungan kartu yang sedang diisi, memakai mesin yang sama dengan pengirimnya: CR.baris diganti sebentar, dihitung, dikembalikan. */
function coba(d) {
  const lama = CR.baris, sem = barisDari(d).map((x, i) => Object.assign({ status: "", pesan: "", hasil: "" }, x, { uid: x.uid || "cu" + i })); let R;
  try { CR.baris = sisipkan(d, sem); R = crResolusi_(); } finally { CR.baris = lama; }
  const milik = r => sem.includes(r.b), o = ringkas(R.filter(milik)); o.ragu = (d.asal || []).some(u => lama.some(b => b.uid === u && crDrafRagu_(b)));
  const lain = R.filter(r => !r.ok && !r.kosong && !milik(r)), g = grup(), rs = (g && g.ringkasan) || {}, k = crNorm_(d.no), sr = d.ec || !k ? [] : lain.filter(r => r.kunci === k);
  const pos = R.findIndex(milik), dulu = sr.filter(r => pos < 0 || r.i < pos);
  o.ada = d.ec || !k ? null : cariRoll(d.no); o.lain = sr.length > 0; o.lanj = !!(o.ada || dulu.length); o.pj = o.ada ? Number(A(o.ada, "kirim")) || 0 : dulu.length ? dulu[0].panjangRoll || 0 : crParse_(d.pj); o.awal = r2((o.ada ? Number(A(o.ada, "aktual")) || 0 : 0) + sum(dulu.map(pakaiR)));
  const U = kg() ? crUjiAktif_() : [], u = U.length === 1 ? U[0] : U.find(x => x.idUji === d.lot);
  o.gpm = !kg() ? null : d.ec ? (rs.gramasiKolam && rs.gramasiKolam.gpm) || (U[0] && U[0].gpm) : o.ada ? Number(o.ada.gpm) : dulu.length ? dulu[0].gpm : u ? u.gpm : null;
  o.kolam = r2((Number(rs[kg() ? "sisaAkhirKg" : "sisaAkhirYd"]) || 0) + sum(lain.map(r => r.endCut ? -pakaiR(r) : r.sisa === undefined ? 0 : kg() ? r.sisa : r.sisa / CR_YD)));
  const ruang = d.ec ? o.kolam : o.pj - o.awal, satu = m => kg() ? per(m) * (o.gpm || 0) / 1000 : per(m) / CR_YD, M = crMarkerCocok_(), mm = id => M.find(m => m.idMarker === id);
  o.tinggal = r2(ruang - o.yd);
  o.muat = i => { const m = mm(d.lap[i].m); if (!m || !(satu(m) > 0)) return 0; const t = ruang - sum(d.lap.map((x, j) => j !== i && mm(x.m) && /^\d+$/.test(String(x.l).trim()) ? satu(mm(x.m)) * Number(x.l) : 0)); return t > 0 ? Math.floor(t / satu(m) + 1e-9) : 0; };
  o.satu = satu; o.ruang = ruang - sum(d.lap.map(x => mm(x.m) && /^\d+$/.test(String(x.l).trim()) ? satu(mm(x.m)) * Number(x.l) : 0));   // bahan saran
  const s = crParse_(d.sisa); delete o.sel; delete o.t;
  if (!d.ec && d.sls && s >= 0) { o.sisa = kg() ? s : r2(s / CR_YD); if (o.pj > 0 && (o.yd || o.awal)) { o.sel = r2(o.sisa - o.tinggal); o.t = tanda(o.sel, o.pj); } }
  /* Roll yang sudah dipotong lalu ditutup tanpa potongan baru: bukan baris cutting (server mewajibkan marker), dikirim sendiri lewat simpanSisaRoll. */
  o.tutup = !d.asal && !d.ec && !kg() && !!d.sls && !!o.ada && o.ada.status === "Dipakai" && !sr.length && !d.lap.some(x => String(x.l).trim());
  o.galat = periksa(d, o); if (!o.galat) o.awas = teguran(d, o); else o.awas = "";
  return o;
}
function periksa(d, o) {
  const no = String(d.no).trim(), nm = "Roll " + no, isi = d.lap.filter(x => String(x.l).trim()), s = crParse_(d.sisa);
  if (!d.tgl) return d.tglMentah ? `Tanggal "${d.tglMentah}" tidak terbaca. Pilih tanggalnya.` : "Isi dulu tanggal potongnya.";
  if (!d.ec) {
    if (!no) return "Isi dulu nomor roll, seperti tulisan di labelnya."; if (crEndCut_(no)) return "Sisa potongan dicatat lewat tombol End cut.";
    if (o.ada && !terbukaKah(o.ada)) return `${nm} sudah selesai. Sisanya dicatat sebagai End cut.`;
    if (o.lain && (!d.asal || crNorm_(no) !== crNorm_(d.no0))) return `${nm} sudah ada di isian yang belum disimpan.`;
    if (!o.lanj && !(o.pj > 0)) return kg() ? `Isi berat ${nm.toLowerCase()} dalam kg.` : `Isi panjang ${nm.toLowerCase()} dalam yard.`;
  }
  if (!isi.length && !o.tutup) return "Isi lapis di marker yang dipakai."; if (isi.some(x => !x.m)) return "Pilih dulu markernya."; if (isi.some(x => !/^\d+$/.test(String(x.l).trim()) || Number(x.l) <= 0)) return "Lapis harus angka bulat di atas 0.";
  if (!d.ec && d.sls && !(s >= 0)) return kg() ? "Isi sisanya dalam kg, atau 0 kalau tidak bersisa." : "Isi sisanya dalam meter, atau 0 kalau tidak bersisa.";
  if (!d.ec && d.sls && o.pj > 0 && o.sisa > o.pj + .01) return kg() ? `Sisa ${rb(s)} kg lebih berat daripada rollnya.` : `Sisa ${rb(s)} m lebih panjang daripada rollnya.`;
  return o.galat || "";
}
function teguran(d, o) {
  if (o.t && o.t.k) return `Selisih ${mnt(o.sel)} ${sat()} (${r1(o.t.p)}%), di atas batas wajar ${WAJAR}%. Ukur ulang sisanya atau cek lapisnya.`;
  if (o.tinggal < -.01) return d.ec ? `Lebih ${rb(-o.tinggal)} ${sat()} dari kumpulan sisa.` : kg() ? `Melebihi berat roll ${rb(-o.tinggal)} kg. Cek lapisnya.` : `Melebihi panjang roll ${rb(-o.tinggal)} yd. Cek lapisnya.`;
  if (/plastik/.test(o.awas)) return "Beratnya di atas 40 kg. Plastik atau kertasnya ikut tertimbang?";
  const isi = lapKartu(d), l = Object.keys(isi).map(id => { const b = rgDi(id, d.asal); return { id, n: b ? isi[id] - Math.max(0, b.sisa) : 0 }; }).find(x => x.n > 0);
  return l ? `${nmPendek(l.id)} lebih ${l.n} lapis dari rencana. Kalau memang perlu, lanjutkan saja.` : "";
}

/* ---------- kartu yang sedang diketik, diingat supaya tidak hilang kalau halamannya ditutup HP ---------- */
const berisi = d => !!(String(d.no).trim() && !d.tetap || String(d.pj).trim() || String(d.sisa).trim() || d.lap.some(x => String(x.l).trim()));
function kartuIngat(d) { if (d.asal) return; const a = ingat.baca(K_KARTU) || {}, id = crDrafId_(); Object.keys(a).forEach(k => { if (!a[k] || Date.now() - Number(a[k].t || 0) > UMUR) delete a[k]; }); if (d && berisi(d)) a[id] = { t: Date.now(), d }; else delete a[id]; ingat.tulis(K_KARTU, a); }
function kartuLupa() { const a = ingat.baca(K_KARTU); if (a && a[crDrafId_()]) { delete a[crDrafId_()]; ingat.tulis(K_KARTU, a); } }
function kartuPutus() {
  const x = (ingat.baca(K_KARTU) || {})[crDrafId_()]; if (!x || !x.d || Date.now() - Number(x.t || 0) > UMUR) return null;
  const d = kartuBaru(Object.assign({}, x.d, { lap: undefined, asal: null })); d.lap = markerKartu().map(m => { const y = (x.d.lap || []).find(z => z.m === m.idMarker); return { m: m.idMarker, l: y ? String(y.l || "") : "" }; }); return berisi(d) ? d : null;
}
const sidikD = d => JSON.stringify([d.no, d.pj, d.lot, d.sls, d.sisa, d.tgl, d.lap.map(x => [x.m, x.l])]);

/* ---------- potongan layar ---------- */
const btn = (t, a, v = "", k = "", x = "") => `<button type="button" class="cu-btn ${k}" data-cu="${a}" data-v="${e(v)}" ${x}>${t}</button>`;
const taut = (t, a, v = "") => `<button type="button" class="cu-tt" data-cu="${a}" data-v="${e(v)}">${t}</button>`;
const inp = (i, v, o = {}) => `<input data-i="${i}" value="${e(v)}" inputmode="${o.m || "decimal"}" placeholder="${e(o.ph || "")}" aria-label="${e(o.lb || "")}" autocomplete="off" spellcheck="false" class="${o.k || ""}" ${o.x || ""}>`;
const fl = (t, isi) => `<label class="cu-fl"><span>${t}</span>${isi}</label>`, h = (k, v) => `<span data-h="${k}">${v}</span>`;
const keluar = (t, url, k = "", x = "") => `<a class="${k}" href="${e(url)}" target="_blank" rel="noopener" ${x}>${t}</a>`;
const tMarker = () => crTautanMarker_(), tCetak = () => "/p/cetak.html?jenis=laporancutting&id=" + encodeURIComponent(CR.po);

const orderOb = () => (CR.daftarPO || []).find(p => p.idPurchaseOrder === CR.po) || { idPurchaseOrder: CR.po, artikel: [] };
const noPO = p => { const id = String(p.idPurchaseOrder || ""), d = id.split("/")[0]; return (CR.daftarPO || []).filter(x => String(x.idPurchaseOrder).split("/")[0] === d).length > 1 ? id : d; };
const nmOrder = p => { const a = (p.artikel || []).filter(Boolean); return a.length ? a.slice(0, 2).join(", ") + (a.length > 2 ? ` +${a.length - 2}` : "") : String(p.idPurchaseOrder || ""); };
const kOrder = p => `PO ${e(noPO(p))}${p.namaKlien ? ", " + e(p.namaKlien) : ""}`;

const grupKw = x => ((CR.lap && CR.lap.kain) || []).find(g => crKunciKw_(g.jenisKain, g.warna) === x.k) || null;
const drafKw = x => x.k === CR.kw ? tunggu().length : (((crDrafBaca_()[crDrafId_(x.k)] || {}).baris) || []).length;
function warna() {
  const K = CR.kwDaftar || [], sama = K.every(x => crNorm_(x.kain) === crNorm_((K[0] || {}).kain)), n = x => ((grupKw(x) || {}).roll || []).length, nama = x => sama ? x.warna || x.kain : x.kain + " " + x.warna;
  if (!K.length) return `<div class="cu-kartu cu-ksg">Order ini belum punya rencana kain dan warna. Lengkapi dulu di halaman Produksi.</div>`; if (K.length === 1) return "";
  if (K.length > 6) return `<div class="cu-kartu cu-wsl">${fl("Kain dan warna", `<select data-i="s.kw"><option value="">Pilih kain dan warna</option>${K.map(x => `<option value="${e(x.k)}" ${x.k === CR.kw ? "selected" : ""}>${e(x.kain + ", " + x.warna)}${n(x) ? ` (${n(x)} roll)` : ""}${drafKw(x) ? ", ada isian belum disimpan" : ""}</option>`).join("")}</select>`)}</div>`;
  return `<div class="cu-kartu cu-wrn"><div class="cu-tabs" role="group" aria-label="Warna kain">${K.map(x => `<button type="button" aria-pressed="${x.k === CR.kw}" data-cu="w" data-v="${e(x.k)}">${e(nama(x))}<span>${n(x) || ""}</span>${drafKw(x) ? '<em aria-label="ada isian belum disimpan"></em>' : ""}</button>`).join("")}</div></div>`;
}
function pilihWarna() {
  return `<div class="cu-kartu"><div class="cu-kj"><h2>Pilih warna</h2></div>${(CR.kwDaftar || []).map(x => { const g = grupKw(x), R = (g && g.roll) || [], b = R.filter(terbukaKah).length, dr = drafKw(x);
    return `<button type="button" class="cu-r" data-cu="w" data-v="${e(x.k)}"><span class="cu-n">${e(x.warna || x.kain)}</span><span class="cu-p">${R.length ? R.length + " <small>roll</small>" : ""}</span>${ik("kanan")}<span class="cu-k">${e(x.kain)}${g && g.ringkasan && g.ringkasan.pcs ? ", " + rb(g.ringkasan.pcs) + " pcs" : ""}${dr ? ", ada isian belum disimpan" : ""}</span><span class="cu-s">${R.length ? b ? b + " belum selesai" : "selesai" : "belum ada"}</span></button>`; }).join("")}</div>`;
}
function order() {
  const p = orderOb(), siap = CR.konteks && CR.lap, kw = siap && crKwAktif_(), mk = kw && crMarkerCocok_().length && (!kg() || crUjiAktif_().length);
  const M = [L() ? "" : keluar("Cetak laporan", tCetak()), L() ? "" : keluar("Buat / ubah marker", tMarker(), "cr-marker-btn"), mk ? `<button type="button" data-cu="tempel">Tempel dari Excel</button>` : "", kw && !kg() ? `<button type="button" data-cu="utuhB">Daftarkan roll utuh</button>` : "", `<button type="button" data-cu="muat">Muat ulang data</button>`, keluar("Hasil Potong", crTautanProduksi_("cutting")), keluar("Re-cut / Panel klien", crTautanProduksi_("gelar"))];
  return `<div class="cu-kartu cu-od"><div class="cu-ordr"><div><h2>${e(nmOrder(p))}</h2><p>${kOrder(p)}</p></div><div class="cu-odk">${L() && siap ? keluar(ik("cetak", 16) + "Cetak laporan", tCetak(), "cu-btn") + keluar("Buat / ubah marker", tMarker(), "cu-btn cr-marker-btn") : ""}${btn("Ganti", "ganti", "", "", 'aria-label="Ganti order"')}${siap ? `<button type="button" class="cu-btn cu-bl" data-cu="menu" aria-label="Menu lain" aria-expanded="${S.menu}">${ik("lain", 18, 3)}</button>` : ""}</div></div>${S.menu && siap ? `<div class="cu-mnu">${M.join("")}</div>` : ""}</div>`;
}
const kabarGalat = () => S.galatMuat ? `<div class="cu-kartu cu-glt" role="alert"><p>${e(S.galatMuat)}</p>${btn("Coba lagi", "ulang")}</div>` : "";

/* ---------- catat potongan ---------- */
function barisRoll(r, a) {
  const t = selesai(r) ? tanda(A(r, "selisih"), A(r, "kirim")) : null, sd = r.status === "Dipakai", lj = a === "lanjut", q = r.pemakaian || [];
  const kiri = lj ? (sd ? "Lanjutkan" : "Mulai potong") : r.pcs ? rb(r.pcs) + " pcs" : r.status === "Belum dipakai" ? "Belum dipotong" : e(r.status), bawah = lj ? (sd ? "sudah " + e(pakaiTeks(q)) : "masih utuh") : `${rb(A(r, "kirim"))} ${sat()}${q.length ? ", " + e(pakaiTeks(q)) : ""}${kg() && r.lot ? ", lot " + e(r.lot) : ""}`;
  return `<button type="button" class="cu-r cu-rl" data-cu="${a}" data-v="${e(r.idRoll)}"><b class="cu-no">${e(r.noRoll || "-")}</b><span class="cu-n">${kiri}</span><span class="cu-p ${t && t.k ? "cu-" + t.k : ""}">${t ? mnt(A(r, "selisih")) : rb(tinggalRoll(r))} <small>${sat()}</small></span>${ik("kanan")}<span class="cu-k">${bawah}</span><span class="cu-s">${t ? r1(t.p) + "%" : sd ? "tersisa" : lj ? (kg() ? "berat" : "panjang") : r.status === "Belum dipakai" ? "utuh" : ""}</span></button>`;
}
const satuanPilih = () => crSatuanTerkunci_() ? "" : `<div class="cu-stn"><span>Satuan roll</span><div class="cu-seg">${[["yd", "Yard"], ["kg", "Kg"]].map(x => `<button type="button" aria-pressed="${sat() === x[0]}" data-cu="satuan" data-v="${x[0]}">${x[1]}</button>`).join("")}</div></div>`;
function catat(T) {
  const kw = crKwAktif_(), kep = `<div class="cu-kj"><h2>Catat potongan</h2><span>${e(kw.kain)}</span></div>`;
  if (!crMarkerCocok_().length) return `<div class="cu-kartu">${kep}<div class="cu-ksg"><p>Belum ada marker siap pakai untuk ${e(kw.kain)}. Buat dulu di halaman Produksi, lalu kembali ke sini.</p>${keluar("Buat marker", tMarker(), "cu-btn cu-ut cr-marker-btn")}</div></div>`;
  if (kg() && !crUjiAktif_().length) return `<div class="cu-kartu">${kep}${satuanPilih()}<div class="cu-uji">${ujiHtml()}</div></div>`;
  const ada = new Set(T.map(k => crNorm_(k.no)).filter(Boolean)), B = roll().filter(r => terbukaKah(r) && !ada.has(crNorm_(r.noRoll))), urut = B.filter(r => r.status === "Dipakai").concat(B.filter(r => r.status !== "Dipakai")), n = S.bukaPenuh ? urut.length : RINGKAS, mati = CR.drafLain ? "disabled" : "", pt = S.k ? null : kartuPutus();
  return `<div class="cu-kartu">${kep}${satuanPilih()}${pt ? `<button type="button" class="cu-r cu-rl cu-pts" data-cu="sambung"><b class="cu-no">${pt.ec ? "EC" : e(pt.no || "?")}</b><span class="cu-n">Teruskan isian tadi</span><span class="cu-p"></span>${ik("kanan")}<span class="cu-k">belum sempat dimasukkan</span><span class="cu-s"></span></button>` : ""}${urut.slice(0, n).map(r => barisRoll(r, "lanjut")).join("")}${urut.length > n ? `<button type="button" class="cu-lagi" data-cu="bukaPenuh">Tampilkan ${urut.length - n} roll lain</button>` : ""}<div class="cu-dua2">${btn(ik("tambah", 16, 2.4) + "Roll baru", "baru", "", "cu-ut", mati)}${btn("End cut", "ec", "", "", mati)}</div></div>`;
}
const ujiHtml = () => crUjiKartu_().replace('<div class="cr-pesan hidden" id="cr-pesan"></div>', "").replace("Tabel isian terbuka sesudah uji pertama tersimpan.", "Roll bisa dicatat sesudah uji pertama tersimpan.");
const kartuUji = () => kg() && crUjiAktif_().length ? `<div class="cu-kartu"><div class="cu-kj"><h2>Uji gramasi</h2></div><div class="cu-uji">${ujiHtml()}</div></div>` : "";

const nilaiH = id => { const x = crEl_(id); return x ? String(x.value || "") : ""; };
function kotakTunggu(T) {
  if (CR.drafLain) return `<div class="cu-kartu cu-tgu" role="alert"><div class="cu-kj"><h2>Dibuka di tab lain</h2></div><p class="cu-tps">Isian warna ini baru saja diubah atau disimpan di tab lain. Supaya tidak tercatat dua kali, tab ini berhenti menyimpan.</p><div class="cu-kkt">${btn("Muat keadaan terakhir", "segarDraf", "", "cu-ut")}</div></div>`;
  if (!T.length) return S.galat ? `<div class="cu-kartu cu-glt" role="alert"><p>${e(S.galat)}</p>${taut("Tutup", "galatT")}</div>` : "";
  const sb = crSibuk_(), kd = nilaiH("cr-kode").trim(), ct = nilaiH("cr-catatan").trim();
  const brs = k => { const o = k.o, ket = k.o.ragu ? `<span class="cu-kun">Jawaban server tidak sampai, mungkin sudah tercatat. Simpan lagi tanpa mengubahnya, tidak akan dobel.</span>` : o.pesan ? `<span class="cu-red">${e(o.pesan)}</span>` : o.galat ? `<span class="cu-kun">${e(o.galat)}</span>` : "", j = k.tgl && k.tgl !== crHariIni_() ? tg(k.tgl) + ", " : "", siap = !o.galat;
    return `<button type="button" class="cu-r cu-rl" data-cu="ubah" data-v="${k.id}" ${sb ? "disabled" : ""}><b class="cu-no">${k.ec ? "EC" : e(k.no || "?")}</b><span class="cu-n">${o.pcs ? rb(o.pcs) + " pcs" : "Belum lengkap"}</span><span class="cu-p ${o.t && o.t.k ? "cu-" + o.t.k : ""}">${!siap ? "" : k.ec ? rb(o.yd) : o.sel !== undefined ? mnt(o.sel) : o.tinggal !== undefined ? mnt(o.tinggal) : ""}${siap ? ` <small>${sat()}</small>` : ""}</span>${ik("kanan")}<span class="cu-k">${j}${o.q.length ? e(pakaiTeks(o.q)) : "lapis belum diisi"}${ket ? "<br>" + ket : ""}</span><span class="cu-s">${!siap ? "" : k.ec ? "End cut" : o.t ? r1(o.t.p) + "%" : "tersisa"}</span></button>`; };
  return `<div class="cu-kartu cu-tgu"><div class="cu-kj"><h2>Belum disimpan</h2><span>${CR.drafGagal ? "hilang kalau halaman ditutup" : "masih di perangkat ini"}</span></div>${S.galat ? `<p class="cu-tps cu-red" role="alert">${e(S.galat)}</p>` : ""}${CR.drafInfo && CR.drafInfo.t && !S.galat ? `<p class="cu-tps">Dipulihkan dari isian terakhir, ${e(crDrafWaktu_(CR.drafInfo.t))}. Periksa dulu sebelum disimpan.</p>` : ""}${T.map(brs).join("")}
  ${S.kode ? `<div class="cu-kdc">${fl("Kode kain", inp("h.kode", nilaiH("cr-kode"), { m: "text", lb: "Kode kain", ph: "boleh kosong", x: sb ? "disabled" : "" }))}${fl("Catatan", inp("h.catatan", nilaiH("cr-catatan"), { m: "text", lb: "Catatan", ph: "boleh kosong", x: 'maxlength="200"' + (sb ? " disabled" : "") }))}<small>Berlaku untuk semua yang disimpan bersama ini.</small></div>` : ""}<div class="cu-kkt cu-kkd">${S.kode ? "" : taut(kd || ct ? `${[kd && "Kode " + e(kd), ct && e(ct)].filter(Boolean).join(", ")}` : "Kode kain dan catatan", "kode")}${sb ? "" : taut("Buang semua", "buangSemua")}</div></div>`;
}
function bilah(T) {
  if (!T.length || CR.drafLain) return ""; const n = T.filter(k => k.o.galat).length, sb = crSibuk_();
  return `<div class="cu-tot cu-melekat cu-kartu"><span role="status">${sb && S.kemajuan ? e(S.kemajuan) : `<b>${rb(sum(T.map(k => k.o.pcs)))} pcs</b><br>${n ? `<span class="cu-kun">${n} belum lengkap</span>` : T.length + " belum disimpan"}`}</span>${btn(sb ? "Menyimpan..." : `Simpan ${T.length} catatan`, "simpan", "", "cu-ut", sb ? "disabled" : "")}</div>`;
}

/* ---------- neraca kain: lima baris yang jumlahnya = material ---------- */
const WRN = { kon: "#3A5FA8", ec: "#5E9BE0", akhir: "#C98A1F", sel: "#BD4335", masih: "" };
function neraca() {
  const g = grup(), kw = crKwAktif_(); if (!g || !g.roll.length && !(g.endCut && g.endCut.gelaran && g.endCut.gelaran.length) && !Object.keys(g.tanpaRoll || {}).length) return `<div class="cu-kartu cu-ksg"><b>Belum ada roll ${e(kw.warna || kw.kain)}</b>Neracanya muncul sesudah roll pertama disimpan.</div>`;
  const s = g.ringkasan || {}, F = n => Number(s[n + (kg() ? "Kg" : "Yd")]) || 0, u = g.ukurSisa, uj = u ? crUkurSisaJumlah_(u.baris) : null, st = sat(), mat = F("material"), b = [
    ["kon", "Konsumsi roll", "digelar langsung dari roll", F("konsumsiRoll")], ["ec", "End cut", s.endCutPcs ? `${rb(s.endCutPcs)} pcs dari kumpulan sisa` : "belum ada", F("endCut")],
    ["akhir", "Sisa potongan", u ? `terukur ${[uj.adaPj && rb(uj.panjang) + " yd", uj.adaKg && rb(uj.berat) + " kg"].filter(Boolean).join(" dan ")}, ${tg(u.tanggal)}` : "hitungan, belum diukur", F("sisaAkhir")],
    ["sel", "Selisih", s.rollSelesai ? `${r1(Math.abs(Number(s.shortPersen) || 0))}% ${F("short") < 0 ? "kurang" : "lebih"} dari ${s.rollSelesai} roll selesai` : "belum ada roll selesai", F("short")],
    ["masih", "Masih di roll", [s.rollSedang && s.rollSedang + " sedang dipotong", s.rollUtuh && s.rollUtuh + " utuh", s.rollLain && s.rollLain + " lain"].filter(Boolean).join(", ") || "semua roll selesai", F("masihDiRoll")]];
  const lepas = r2(mat - (F("konsumsiRoll") + F("endCut") + F("sisaAkhir") + F("masihDiRoll") - F("short"))), sz = crSizeKolom_(s.perSize), kt = { sel: tanda(F("short"), F("kirimSelesai") || mat).k }, cat = [];
  if (Math.abs(lepas) > .05) cat.push(`${mnt(lepas)} ${st} tidak masuk kelima baris di atas.`);
  const tr = Object.keys(g.tanpaRoll || {}).map(j => { const t = g.tanpaRoll[j]; return `${t.gelaran} gelaran ${j}, ${t.pcs} pcs`; }); if (tr.length) cat.push(`Dicatat tanpa roll lewat form lama, tidak masuk neraca: ${tr.join("; ")}.`);
  if (kg()) { const gr = (g.gramasi || []).map(x => `${x.lot || x.idUji} ${rb(x.gpm)} g/m`); if (gr.length) cat.unshift(`Gramasi ${gr.join(", ")}${s.gramasiKolam && s.gramasiKolam.gpm ? `, kumpulan sisa ${rb(s.gramasiKolam.gpm)} g/m${s.gramasiKolam.perkiraan ? " (perkiraan)" : ""}` : ""}.`); }
  return `<div class="cu-kartu cu-nr"><div class="cu-kj"><h2>${rb(mat)} ${st} jadi ${rb(s.pcs || 0)} pcs</h2></div><div class="cu-btg" role="img" aria-label="Pembagian ${rb(mat)} ${st} kain, rinciannya di bawah">${b.map(x => { const v = x[0] === "sel" ? -x[3] : x[3]; return v > 0 ? `<i class="cu-${x[0]}" style="flex:${v} 0 0;background:${WRN[x[0]]}" title="${x[1]} ${rb(v)} ${st}"></i>` : ""; }).join("")}</div>
  ${b.map(x => { const k = x[0] === "sel" ? kt.sel : x[3] < -.005 ? "red" : ""; return `<div class="cu-nb"><i class="cu-${x[0]}" style="background:${WRN[x[0]]}"></i><div><b>${x[1]}</b><small>${x[2]}</small></div>${x[0] === "akhir" && s.rollSelesai > 0 ? taut(u ? "Lihat ukuran" : "Ukur sisa", "ukur") : ""}<span class="cu-num ${k ? "cu-" + k : ""}">${mnt(x[3])}</span></div>`; }).join("")}
  ${sz.length ? `<div class="cu-uks" style="--n:${Math.min(sz.length, 6)}">${sz.map(z => `<div>${e(z)}<b>${rb(s.perSize[z] || 0)}</b></div>`).join("")}</div>` : ""}${cat.length ? `<p class="cu-tps cu-ctt">${cat.map(e).join("<br>")}</p>` : ""}</div>`;
}
const catatanLap = () => { const X = CR.lap || {}, b = X.satuanTakTerbaca || [], a = [crTeksYatim_(X), b.length ? `Tidak masuk neraca karena satuan atau lotnya tidak terbaca: ${b.join("; ")}.` : ""].filter(Boolean); return a.length ? `<p class="cu-tps cu-luar">${e(a.join(" "))}</p>` : ""; };

/* ---------- daftar roll ---------- */
const FIL = { semua: ["Semua", () => true], beda: ["Selisih > 3%", r => selesai(r) && !!tanda(A(r, "selisih"), A(r, "kirim")).k], buka: ["Belum selesai", r => !selesai(r)] };
/** Tata laptop menurut lebar yang dibutuhkan tabel roll: "sisi" = tabel di samping kolom catat, "bawah" = tabel selebar halaman, "baris" = tidak muat, dipakai baris seperti di HP. */
function tata() { const b = 712 + 48 * crSizeKolom_(((grup() || {}).ringkasan || {}).perSize).length, ada = ($("#cu-app") || {}).clientWidth || innerWidth - 40; return !L() ? "hp" : b <= ada - 406 ? "sisi" : b <= ada ? "bawah" : "baris"; }
function daftarRoll() {
  const g = grup(), E = (g && g.endCut && g.endCut.gelaran) || [], semua = roll(), T = /sisi|bawah/.test(tata()); if (!semua.length && !E.length) return ""; const X = q => kg() ? q.aktualKg : q.aktualYd;
  const a = semua.filter(FIL[S.fil][1]), n = T || S.penuh ? a.length : RINGKAS, ec = S.fil === "semua" && a.length <= n && E.length;
  const kp = `<div class="cu-kj"><h2>${semua.length} roll</h2>${T ? "" : "<span>selisih per roll</span>"}</div><div class="cu-chp cu-fl3">${Object.entries(FIL).map(([k, f]) => `<button type="button" aria-pressed="${S.fil === k}" data-cu="fil" data-v="${k}">${f[0]} <span>${semua.filter(f[1]).length}</span></button>`).join("")}</div>`;
  if (!T) return `<div class="cu-kartu">${kp}${a.slice(0, n).map(r => barisRoll(r, "rinci")).join("") || '<p class="cu-ksg">Tidak ada.</p>'}${ec ? E.map(q => `<button type="button" class="cu-r cu-rl" data-cu="rinciEc"><b class="cu-no">EC</b><span class="cu-n">${rb(q.pcs)} pcs</span><span class="cu-p">${rb(X(q))} <small>${sat()}</small></span>${ik("kanan")}<span class="cu-k">${tg(q.tanggal)}, ${e(pakaiTeks([q]))}</span><span class="cu-s">End cut</span></button>`).join("") : ""}${a.length > n ? `<button type="button" class="cu-lagi" data-cu="penuh">Tampilkan semua ${a.length} roll</button>` : ""}</div>`;
  const s = g.ringkasan || {}, F = k => s[k + (kg() ? "Kg" : "Yd")], SZ = crSizeKolom_(s.perSize), sz = o => SZ.map(z => `<td class="cu-an">${(o || {})[z] || ""}</td>`).join("");
  const brs = r => { const q = r.pemakaian && r.pemakaian.length ? r.pemakaian : [null], t = selesai(r) ? tanda(A(r, "selisih"), A(r, "kirim")) : null; return q.map((x, i) => { const ak = i === q.length - 1;
    return `<tr class="${ak ? "" : "cu-sm"}" data-cu="rinci" data-v="${e(r.idRoll)}">${i ? "" : `<td rowspan="${q.length}" class="cu-nr2"><button type="button" data-cu="rinci" data-v="${e(r.idRoll)}">${e(r.noRoll || "-")}</button></td><td rowspan="${q.length}" class="cu-an">${rb(A(r, "kirim"))}</td>`}<td>${x ? tg(x.tanggal) : ""}</td><td class="cu-mkr">${x ? `${e(nmPendek(x.idMarker))} <small>× ${x.lapis}</small>` : `<small>${r.status === "Belum dipakai" ? "belum dipotong" : e(r.status.toLowerCase())}</small>`}</td><td class="cu-an">${x ? rb(X(x)) : ""}</td><td class="cu-an">${!ak ? "" : t ? rb(A(r, "sisa")) : r.status === "Dipakai" ? `<small>${rb(tinggalRoll(r))} di roll</small>` : ""}</td><td class="cu-an ${t && ak && t.k ? "cu-" + t.k : ""}">${t && ak ? mnt(A(r, "selisih")) + (t.k ? ` <small class="cu-${t.k}">${r1(t.p)}%</small>` : "") : ""}</td>${sz(x ? x.perSize : {})}<td class="cu-an"><b>${x ? rb(x.pcs) : ""}</b></td></tr>`; }).join(""); };
  return `<div class="cu-kartu cu-tbl">${kp}<table><thead><tr><th style="width:58px">Roll</th><th class="cu-an" style="width:76px">${kg() ? "Berat" : "Panjang"}</th><th style="width:72px">Tanggal</th><th>Marker</th><th class="cu-an" style="width:86px">Aktual</th><th class="cu-an" style="width:100px">Sisa</th><th class="cu-an" style="width:110px">Selisih</th>${SZ.map(z => `<th class="cu-an" style="width:48px">${e(z)}</th>`).join("")}<th class="cu-an" style="width:66px">Total</th></tr></thead><tbody>${a.map(brs).join("") || `<tr><td colspan="${8 + SZ.length}">Tidak ada.</td></tr>`}${ec ? E.map(q => `<tr class="cu-ec" data-cu="rinciEc"><td colspan="2"><button type="button" data-cu="rinciEc">End cut</button></td><td>${tg(q.tanggal)}</td><td class="cu-mkr">${e(nmPendek(q.idMarker))} <small>× ${q.lapis}</small></td><td class="cu-an">${rb(X(q))}</td><td></td><td></td>${sz(q.perSize)}<td class="cu-an"><b>${rb(q.pcs)}</b></td></tr>`).join("") : ""}</tbody>
  ${S.fil === "semua" ? `<tfoot><tr><td>Total</td><td class="cu-an">${rb(F("material") || 0)}</td><td></td><td></td><td class="cu-an">${rb(r2((F("konsumsiRoll") || 0) + (F("endCut") || 0)))}</td><td class="cu-an">${rb(F("sisaRoll") || 0)}</td><td class="cu-an">${mnt(F("short") || 0)}</td>${sz(s.perSize)}<td class="cu-an">${rb(s.pcs || 0)}</td></tr></tfoot>` : ""}</table></div>`;
}

/* ---------- pilih order ---------- */
function daftarOrder() {
  if (!S.daftarSiap) return S.galatMuat ? "" : '<p class="cu-ksg">Memuat daftar order...</p>';
  const a = crPoSaring_(S.cari), b = p => `<button type="button" class="cu-r" data-cu="po" data-v="${e(p.idPurchaseOrder)}"><span class="cu-n">${e(nmOrder(p))}</span><span class="cu-p"></span>${ik("kanan")}<span class="cu-k">${kOrder(p)}</span></button>`, sisa = (x, n) => x.length > n ? `<p class="cu-ksg">${x.length - n} order lain. Ketik nama artikel, klien, atau nomor PO.</p>` : "";
  if (S.cari.trim()) return (a.slice(0, 50).map(b).join("") || '<p class="cu-ksg">Tidak ada order berjalan yang cocok.</p>') + sisa(a, 50);
  const T = ((ingat.baca(K_ORDER) || {}).a || []).map(id => a.find(p => p.idPurchaseOrder === id)).filter(Boolean).slice(0, 3), R = a.filter(p => !T.includes(p));
  return (T.length ? `<div class="cu-g"><b>Terakhir dibuka di perangkat ini</b></div>${T.map(b).join("")}` : "") + (R.length ? `<div class="cu-g ${T.length ? "cu-grs" : ""}"><b>${T.length ? "Order lain yang berjalan" : "Order yang berjalan"}</b></div>${R.slice(0, 40).map(b).join("")}${sisa(R, 40)}` : "") || '<p class="cu-ksg">Tidak ada order yang berjalan.</p>';
}
const layPilih = () => `<div class="cu-pl">${kabarGalat()}<div class="cu-cari">${ik("cari", 16)}<input type="search" data-i="s.cari" value="${e(S.cari)}" placeholder="Cari artikel, klien, atau PO" aria-label="Cari order" autocomplete="off" spellcheck="false"></div><div class="cu-kartu" data-h="po">${daftarOrder()}</div>${CR.po ? `<div class="cu-kkb">${taut("Batal, kembali ke " + e(nmOrder(orderOb())), "batalGanti")}</div>` : ""}</div>`;
const kakiHal = () => `<div class="cu-kkb">${taut("Pakai tampilan lama (tabel)", "lama")}</div>`;

function halaman() {
  if (S.pilih || !CR.po) return layPilih() + kakiHal();
  if (!CR.konteks || !CR.lap) return order() + (kabarGalat() || '<div class="cu-kartu cu-ksg">Memuat marker dan roll...</div>');
  const at = `<div class="cu-atas2">${order()}${crKwAktif_() || !(CR.kwDaftar || []).length ? warna() : ""}</div>` + kabarGalat(), segar = crEl_("cr-segarkan") ? '<p class="cu-tps cu-luar" role="status">Memperbarui angka...</p>' : "";
  if (!crKwAktif_()) return at + ((CR.kwDaftar || []).length ? `<div class="cu-sdr">${pilihWarna()}</div>` : "") + kakiHal();
  const T = tunggu(), [rg, belum] = kartuRencana(), c = catat(T) + belum, t = kotakTunggu(T), b = bilah(T), n = neraca(), d = daftarRoll();
  return at + segar + (L() ? tata() !== "sisi" ? `<div class="cu-ck cu-lega"><div>${rg}${c}${t}${b}${kartuUji()}</div><div>${n}</div></div>${d}` : `<div class="cu-ck"><div>${c}${t}${b}${n}${kartuUji()}</div><div>${rg}${d}</div></div>` : rg + c + t + n + d + kartuUji() + b) + catatanLap() + kakiHal();
}

/* ---------- kartu melayang ---------- */
const bingkai = (judul, ket, isi, kaki, o = {}) => `<div class="cu-ov" data-cu="luar"><section class="cu-md ${o.k || ""}" role="dialog" aria-modal="true" aria-labelledby="cu-jd"><header><div><h2 id="cu-jd">${judul}</h2><p>${ket}</p></div><div class="cu-kn"><button type="button" data-cu="tutup" class="cu-ttp" aria-label="Tutup">${ik("tutup", 20)}</button></div></header><div class="cu-bd cu-form">${isi}</div>${o.ps === undefined ? "" : `<div data-h="ps" class="cu-psw">${o.ps}</div>`}${kaki ? `<div class="cu-kaki">${kaki}</div>` : ""}</section></div>`;
const kwTeks = () => { const k = crKwAktif_() || {}; return e([k.kain, k.warna].filter(Boolean).join(" ")); };
const H = {   // bagian kartu roll yang berubah selagi diketik; kotaknya sendiri tidak digambar ulang
  ps: o => { const k = S.k, g = k.galat || (k.coba && o.galat); return g ? `<div class="cu-psn" role="alert"><span class="cu-red">${e(g)}</span></div>` : o.awas ? `<div class="cu-psn cu-krg2"><span class="cu-kun">${e(o.awas)}</span></div>` : ""; },
  an: o => { const d = S.k.d, b = o.pj > 0 || d.ec, u = `<small>${sat()}</small>`; return `<div>Hasil<b>${rb(o.pcs)} <small>pcs</small></b></div><div>Terpakai<b>${rb(o.yd)} ${u}</b></div>${o.sel !== undefined ? `<div>Selisih<b class="${o.t.k ? "cu-" + o.t.k : ""}">${mnt(o.sel)} ${u}</b></div>` : `<div>${d.ec ? "Kumpulan sisa" : "Tersisa"}<b class="${b && o.tinggal < -.01 ? "cu-red" : ""}">${b ? mnt(o.tinggal) : "–"} ${u}</b></div>`}`; },
  st: o => { if (kg()) return o.pj > 0 ? `hitungan ${mnt(o.tinggal)} kg` : ""; const s = crParse_(S.k.d.sisa); return s >= 0 ? `= ${rb(r2(s / CR_YD))} yd` : o.pj > 0 && o.tinggal >= 0 ? `hitungan ${rb(r2(o.tinggal * CR_YD))} m` : ""; },
  ut: o => S.k.d.ec || S.k.d.tetap || S.k.d.lap.some(x => String(x.l).trim()) || kg() || o.ada || S.k.d.sls ? "" : taut("Daftarkan saja, belum dipotong", "daftar"),
  kt: o => o.ada && terbukaKah(o.ada) && !S.k.d.tetap ? `<p class="cu-pet">Roll ${e(o.ada.noRoll)} sudah terdaftar, masih ${rb(tinggalRoll(o.ada))} ${sat()}.</p>` : "",
  /** Isi roll ini menurut rencana. Hanya kalimat, tidak mengisi kotaknya: yang dicatat harus yang benar-benar digelar. */
  sr: o => {
    const d = S.k.d, isi = lapKartu(d), B = d.ec || d.sls || !(o.pj > 0) ? [] : rencana(d.asal).flatMap(r => r.baris).filter(b => b.rencana !== null).map(b => Object.assign({}, b, { sisa: b.sisa - (isi[b.m.idMarker] || 0) }));
    if (!B.length) return ""; if (B.every(b => b.sisa <= 0)) return "Lapisnya sudah cukup menurut rencana.";
    const q = grSaran_(B, o.ruang, o.satu); return q.length ? `${Object.keys(isi).length ? "Masih muat" : "Saran"}: ${q.map(x => { const t = nmPendek(x.m.idMarker), k = nb(` × ${x.l}`); return `<b>${e(t.length > 18 ? t + k : nb(t + k))}</b>`; }).join(", lalu ")}` : "";
  },
  ms: o => S.k.sibuk ? "Menyimpan..." : S.k.d.asal ? "Simpan ubahan" : o.tutup ? "Tutup roll" : "Masukkan"
};
/** Sisa rencananya tidak memuat isian kartu ini, jadi angkanya diam selagi diketik. */
const muatT = (o, i) => { const n = o.muat(i), b = rgDi(S.k.d.lap[i].m, S.k.d.asal); return (!b ? "" : b.sisa > 0 ? `, <em class="cu-rgl">${b.sisa} lapis lagi</em>` : b.sisa < 0 ? `, lebih ${-b.sisa} lapis` : ", sudah cukup") + (n ? `, ${nb(`muat ${n}${b ? "" : " lapis"}`)}` : ""); };
function kRoll() {
  const d = S.k.d, o = coba(d), r = d.tetap ? o.ada : null, M = crMarkerCocok_(), mm = id => M.find(m => m.idMarker === id), U = kg() ? crUjiAktif_() : [], mati = S.k.sibuk ? "disabled" : "", lebih = d.lap.length > RINGKAS + 1 && !d.semua, tampil = (x, i) => !lebih || i < RINGKAS || String(x.l).trim() || x.pilih, st = sat();
  const atas = d.ec ? "" : r ? `<div class="cu-sel3"><div>${kg() ? "Berat" : "Panjang"}<b>${rb(A(r, "kirim"))} <small>${st}</small></b></div><div>Sudah dipakai<b>${rb(A(r, "aktual") || 0)} <small>${st}</small></b></div><div>Masih ada<b>${rb(tinggalRoll(r))} <small>${st}</small></b></div></div>`
    : `<div class="cu-dua">${fl("No roll", inp("f.no", d.no, { m: "text", lb: "No roll", ph: "di label roll", x: mati }))}${fl(kg() ? "Berat roll (kg)" : "Panjang roll (yd)", inp("f.pj", o.lanj ? rb(o.pj) : d.pj, { lb: kg() ? "Berat roll dalam kg" : "Panjang roll dalam yard", ph: kg() ? "ditimbang" : "di label roll", x: o.lanj ? "disabled" : mati }))}</div><div data-h="kt">${H.kt(o)}</div>${U.length > 1 && !o.lanj ? fl("Lot", `<select data-i="f.lot"><option value="">Pilih lot</option>${U.map(u => `<option value="${e(u.idUji)}" ${u.idUji === d.lot ? "selected" : ""}>${e(crUjiLabel_(u))}</option>`).join("")}</select>`) : ""}`;
  const brs = (x, i) => { const m = mm(x.m); return x.pilih ? `<div class="cu-brs"><div><select data-i="f.lap.${i}.m" aria-label="Marker"><option value="">Pilih marker</option>${M.map(y => `<option value="${e(y.idMarker)}" ${y.idMarker === x.m ? "selected" : ""}>${e(crMarkerNama_(y, M))}</option>`).join("")}</select></div>${inp(`f.lap.${i}.l`, x.l, { m: "numeric", lb: "Lapis", ph: "0", k: "cu-kcl" })}</div>` : m ? `<label class="cu-brs"><div><b>${e(crMarkerNama_(m, M))}</b><small>${m.pcsPerLapis} pcs per lapis${h("mt" + i, muatT(o, i))}</small></div>${inp(`f.lap.${i}.l`, x.l, { m: "numeric", lb: "Lapis " + crMarkerNama_(m, M), ph: "0", k: "cu-kcl", x: mati })}</label>` : ""; };
  const isi = `${o.ragu ? '<p class="cu-pit">Jawaban server untuk isian ini tidak sampai, jadi mungkin sudah tercatat. Cek dulu di daftar roll. Kalau sudah ada, hapus isian ini; kalau belum, simpan lagi tanpa mengubahnya.</p>' : ""}${atas}<div class="cu-wr"><header><b>Lapis per marker</b><span>isi yang dipakai saja</span></header><p class="cu-sr" data-h="sr">${H.sr(o)}</p>${d.lap.map((x, i) => tampil(x, i) ? brs(x, i) : "").join("")}${lebih ? `<button type="button" class="cu-lagi" data-cu="semuaM">Tampilkan semua ${d.lap.length} marker</button>` : ""}</div>
  ${d.ec ? "" : `<div><span class="cu-lbl">Rollnya sudah selesai?</span><div class="cu-seg"><button type="button" aria-pressed="${d.sls === false}" data-cu="sls" data-v="0" ${mati}>Belum</button><button type="button" aria-pressed="${d.sls === true}" data-cu="sls" data-v="1" ${mati}>Selesai</button></div>${d.sls ? `<label class="cu-ssr"><span>${kg() ? "Sisa ditimbang" : "Sisa diukur"}</span>${inp("f.sisa", d.sisa, { lb: kg() ? "Sisa roll dalam kg" : "Sisa roll dalam meter", ph: "0", x: mati })}<span>${kg() ? "kg" : "meter"}</span>${h("st", H.st(o))}</label>` : ""}</div>`}
  <div class="cu-sel3" data-h="an">${H.an(o)}</div>${d.btg ? fl("Tanggal potong", `<input type="date" data-i="f.tgl" value="${e(d.tgl)}" max="${crHariIni_()}">`) : `<div class="cu-tgr">Dipotong ${d.tgl === crHariIni_() ? "hari ini, " : ""}${tg(d.tgl)} ${taut("Ubah", "tgB")}${d.asal ? taut("Hapus isian", "hapus") : h("ut", H.ut(o))}</div>`}`;
  const baru = !d.asal && !d.ec && !d.tetap, n = tunggu().length;
  return bingkai(d.ec ? "End cut" : d.tetap || d.asal && d.no ? "Roll " + e(d.no) : d.asal ? "Roll tanpa nomor" : "Roll baru", kwTeks() + (n && !d.asal ? `, ${n} belum disimpan` : ""), isi, `${baru ? btn("Roll berikutnya", "lagi", "", "", mati) : btn("Batal", "tutup", "", "", mati)}${btn(h("ms", H.ms(o)), "masuk", "", "cu-ut", mati)}`, { ps: H.ps(o) });
}
const potong = (q, i) => `<div class="cu-gl"><div><b>${e(nmPendek(q.idMarker))} × ${q.lapis}</b><small>${tg(q.tanggal)}, ${rb(kg() ? q.aktualKg : q.aktualYd)} ${sat()}</small></div><div><b>${rb(q.pcs)} pcs</b>${q.idPemakaian ? `<button type="button" class="cu-tt" data-cu="koreksi" data-v="${e(q.idPemakaian)}" aria-label="Koreksi ${e(nmPendek(q.idMarker))} ${q.lapis} lapis">Koreksi</button>` : ""}</div><p>${crSizeKolom_(q.perSize).map(z => nb(`${e(z)} ${q.perSize[z]}`)).join(", ")}</p></div>`;
function kRinci() {
  const r = roll().find(x => x.idRoll === S.k.v); if (!r) return ""; const t = selesai(r) ? tanda(A(r, "selisih"), A(r, "kirim")) : null, st = sat(), q = r.pemakaian || [], bisa = terbukaKah(r) && !CR.drafLain && crMarkerCocok_().length && !tunggu().some(k => crNorm_(k.no) === crNorm_(r.noRoll));
  const isi = `<div class="cu-sel3"><div>${kg() ? "Berat" : "Panjang"}<b>${rb(A(r, "kirim"))} <small>${st}</small></b></div><div>Aktual<b>${rb(A(r, "aktual") || 0)} <small>${st}</small></b></div><div>${t ? "Sisa" : "Masih ada"}<b>${rb(t ? A(r, "sisa") : tinggalRoll(r))} <small>${st}</small></b></div></div>${t ? `<div class="cu-wr ${t.k ? "cu-pen" : ""}"><div class="cu-brs"><div><b>Selisih ${mnt(A(r, "selisih"))} ${st}</b><small>${r1(t.p)}% dari ${kg() ? "berat" : "panjang"} roll, ${t.k ? "di atas" : "dalam"} batas wajar ${WAJAR}%${r.satuanUkur === "m" && r.sisaUkur !== null ? `. Sisa diukur ${rb(r.sisaUkur)} m` : ""}</small></div></div></div>` : ""}${q.length ? `<div class="cu-wr">${q.map(potong).join("")}</div>` : ""}`;
  return bingkai("Roll " + e(r.noRoll || "-"), `${kwTeks()}, ${t ? "selesai" : q.length ? "sedang dipotong" : "belum dipotong"}${kg() && r.lot ? ", lot " + e(r.lot) : ""}`, isi, btn("Tutup", "tutup", "", bisa ? "" : "cu-ut cu-pnh") + (bisa ? btn("Catat potongan", "lanjut", r.idRoll, "cu-ut") : ""));
}
function kEc() { const E = ((grup() || {}).endCut || {}).gelaran || []; return E.length ? bingkai("End cut", `${kwTeks()}, ${E.length} gelaran dari kumpulan sisa`, `<div class="cu-wr">${E.map(potong).join("")}</div>`, btn("Tutup", "tutup", "", "cu-ut cu-pnh")) : ""; }
const MD = {
  roll: kRoll, rinci: kRinci, ec: kEc,
  ukur: () => { const g = grup(); return g ? bingkai("Ukur sisa akhir", kwTeks(), crUkurSisaBlok_(g), "", { k: "cu-lama2" }) : ""; },
  tempel: () => bingkai("Tempel dari Excel", kwTeks(), '<div id="cr-tempel" class="cr-tempel hidden"></div>', "", { k: "cu-lama2" }),
  utuh: () => bingkai("Daftarkan roll utuh", kwTeks() + ", belum dipotong", '<p class="cu-tps">Supaya ikut neraca dan laporan cutting. Kalau nanti dipotong, rollnya tinggal diketuk.</p><div id="cu-utuh"></div>', "", { k: "cu-lama2" })
};

/* ---------- menggambar ---------- */
const aktif = () => { try { return localStorage.getItem(K_RUPA) !== "lama"; } catch (x) { return true; } };
const fokusK = w => { const a = document.activeElement; if (!a || !w || !w.contains(a)) return null; const d = a.dataset || {}, lm = ["ug", "us"].find(k => d[k]); let s = null, t = null; try { s = a.selectionStart; t = a.selectionEnd; } catch (x) { /* jenis isian tanpa seleksi */ } return { sel: lm ? `[data-${lm}="${d[lm]}"]` + (d.i === undefined ? "" : `[data-i="${d.i}"]`) : d.i ? `[data-i="${d.i}"]` : d.cu ? `[data-cu="${d.cu}"][data-v="${CSS.escape(d.v || "")}"]` : "", s, t }; };
const fokusB = (w, f) => { const x = f && f.sel && w.querySelector(f.sel); if (!x) return; x.focus({ preventScroll: true }); if (f.s !== null && x.setSelectionRange) try { x.setSelectionRange(f.s, f.t); } catch (z) { /* tanggal */ } };
function cuGambarLayar_() { const w = $("#cu-app"); if (!w) return; const f = fokusK(w); w.innerHTML = halaman(); fokusB(w, f); }
let tergambar = "", sidikM = "", kunciGulir = false;
/** Isi kartu ukur, tempel, dan roll utuh milik mesin lama dan hanya ada di DOM: selama kartunya sama, tidak digambar ulang. Kartu roll yang sedang diketik
 *  tidak digambar ulang oleh data yang datang sendiri (latar = true), hanya angkanya; kecuali daftar markernya berubah. */
function cuGambarKartu_(latar) {
  const w = $("#cu-lapis"); if (!w) return; let k = S.k;
  if (k && k.j === "ukur") { k.mode = CR.ukurSisa ? "isi" : "lihat"; if (!CR.ukurSisa && !(grup() || {}).ukurSisa) k = S.k = null; }
  const jn = k ? k.j + k.id + (k.mode || "") : "", sm = crMarkerCocok_().map(m => m.idMarker + m.kodeMarker + per(m)).join(), a = document.activeElement;
  if (k && jn === tergambar && /ukur|tempel|utuh/.test(k.j)) return;
  if (latar && k && k.j === "roll" && jn === tergambar && sm === sidikM && a && w.contains(a) && /INPUT|SELECT/.test(a.tagName)) { segarkan(); return; }
  if (k && k.j === "roll" && sm !== sidikM && jn === tergambar) { const lama = k.d.lap; k.d.lap = markerKartu().map(m => lama.find(x => x.m === m.idMarker && !x.pilih) || { m: m.idMarker, l: "" }).concat(lama.filter(x => x.pilih || !markerKartu().some(m => m.idMarker === x.m) && String(x.l).trim()).map(x => Object.assign(x, { pilih: true, m: markerKartu().some(m => m.idMarker === x.m) ? x.m : "" }))); }
  const ut = crEl_("cr-utuh"), rumah = crEl_("cr-laporan"); if (ut && w.contains(ut) && rumah) rumah.parentNode.insertBefore(ut, rumah);   // kartu roll utuh mesin lama dipinjam, dikembalikan sebelum wadahnya diganti
  const f = fokusK(w), g = w.querySelector(".cu-bd"), y = g ? g.scrollTop : 0, sama = jn === tergambar; sidikM = sm; let isi = k ? MD[k.j]() : ""; if (k && !isi) { S.k = k = null; isi = ""; }
  w.innerHTML = isi; tergambar = k ? jn : "";
  if (!!k !== kunciGulir) { kunciGulir = !!k; document.body.style.overflow = k ? "hidden" : ""; }
  if (!k) return; if (sama) { w.querySelector(".cu-bd").scrollTop = y; fokusB(w, f); return; }
  if (k.j === "utuh") { $("#cu-utuh").appendChild(ut); crUtuh_().buka = true; crRenderUtuh_(); } if (k.j === "tempel") crTempelBuka_(); else (w.querySelector(k.fokus || ".cu-ttp") || w.querySelector(".cu-ttp")).focus({ preventScroll: true });
}
function cuGambar_(latar) { if (!aktif()) return; cuGambarLayar_(); cuGambarKartu_(latar); }
function segarkan() {
  const w = $("#cu-lapis"); if (!w || !S.k || S.k.j !== "roll") return; const o = coba(S.k.d);
  w.querySelectorAll("[data-h]").forEach(x => { const k = x.dataset.h, t = /^mt\d/.test(k) ? muatT(o, Number(k.slice(2))) : H[k] ? H[k](o) : null; if (t !== null && x.innerHTML !== t) x.innerHTML = t; });
  const p = w.querySelector('[data-i="f.pj"]'); if (p && !S.k.sibuk) { p.disabled = o.lanj; if (p !== document.activeElement) p.value = o.lanj ? rb(o.pj) : S.k.d.pj; }
}
let jam; function pesan(t) { const w = $("#cu-pesan"); if (!w) return; w.textContent = t; clearTimeout(jam); if (t) jam = setTimeout(() => { w.textContent = ""; }, 4200); }
function tanya(judul, ket, tombol, ya) {
  if (typeof rjdKartu_ !== "function") { if (window.confirm(judul + "\n" + ket)) ya(); return; }
  rjdKartu_({ id: "cu-tanya", judul, ket: e(ket), isian: [], tombol, bahaya: true, tidak: "Kembali", kirim: () => { ya(); return Promise.resolve(true); } });
}

/* ---------- perabot mesin lama ---------- */
function perabot_() {
  const el = crEl_("cr-form"); if (!el || el.querySelector(".cu-perabot")) return;
  const t = nilaiH("cr-tanggal"), k = nilaiH("cr-kode"), c = nilaiH("cr-catatan");
  el.innerHTML = '<div class="cu-perabot"><input id="cr-tanggal" type="date"><input id="cr-kode" type="text"><input id="cr-catatan" type="text"><button id="cr-simpan" type="button">Simpan semua</button><div id="cr-isian-body"></div><div id="cr-pesan"></div></div>';
  crEl_("cr-tanggal").value = t || crHariIni_(); crEl_("cr-kode").value = k; crEl_("cr-catatan").value = c;
}
function bekukan_() { crResolusi_().forEach(r => { if (!r.ok && !r.kosong && !r.b.tanggal && !r.b.tglMentah && r.tanggal) r.b.tanggal = r.tanggal; }); }

/* ---------- aksi ---------- */
const bukaK = (j, o = {}) => { S.menu = false; S.k = Object.assign({ j, id: ++nomor }, o); };
const bukaRoll = (d, fokus) => { bukaK("roll", { d, fokus, awal: sidikD(d), coba: false, galat: "", sibuk: false }); };
const teruskan = cocok => { const d = kartuPutus(); return d && cocok(d) ? d : null; };   // isian jenis yang sama yang tadi terputus dilanjutkan, bukan ditimpa kartu kosong
const rollId = id => roll().find(r => r.idRoll === id);
/** Isian kartu masuk ke "Belum disimpan". Ditolak selama kiriman berjalan: ujung Simpan mengosongkan CR.baris dan kartu ini akan ikut hilang. */
function masukkan() {
  const k = S.k, o = coba(k.d); k.coba = true; k.galat = "";
  if (CR.drafLain) k.galat = "Isian warna ini sedang dipakai di tab lain. Tutup kartu ini, lalu ketuk Muat keadaan terakhir."; else if (crSibuk_()) k.galat = "Masih menyimpan yang tadi. Tunggu sebentar, lalu ketuk lagi.";
  if (k.galat || o.galat) return false;
  if (k.d.sls === null) k.d.sls = false; cuTerapkan_(k.d); CR.pesan = null; S.galat = ""; S.salah = false; crDrafSimpan_(); if (!k.d.asal) kartuLupa(); return true;
}
async function simpan() {
  if (crSibuk_()) return; const T = tunggu(), salah = T.filter(k => k.o.galat); if (!T.length) return;
  if (salah.length) { S.galat = `${namaK(salah[0])}: ${salah[0].o.galat}${salah.length > 1 ? ` Masih ada ${salah.length - 1} lagi yang belum lengkap.` : ""} Belum ada yang dikirim.`; cuGambar_(); const x = $("#cu-app .cu-tgu"); if (x) x.scrollIntoView({ block: "center" }); return; }
  const semua = CR.baris.slice(), kon = CR.konteks, pcs = sum(T.map(k => k.o.pcs)); S.galat = ""; S.kemajuan = "Menyimpan..."; CR.drafInfo = null;
  const janji = crSimpanSemua(); cuGambar_(); await janji; S.kemajuan = "";
  const ok = semua.filter(b => b.status === "ok"), sisa = CR.baris.filter(b => b.status !== "ok"), awas = [...new Set(ok.map(b => (String(b.hasil).split(" -- PERHATIAN: ")[1] || "").trim()).filter(Boolean))];
  CR.pesan = null; CR.baris = sisa;   // yang sudah tersimpan keluar dari kotaknya; angkanya menyusul dari muat ulang neraca
  if (ok.length) S.susul = { d: kon, kw: CR.kw, b: (S.susul && S.susul.d === kon && S.susul.kw === CR.kw ? S.susul.b : []).concat(ok) };
  if (sisa.length) S.galat = ok.length ? `${ok.length} gelaran tersimpan, ${sisa.length} belum. Simpan lagi untuk mengirim sisanya saja.` : "Belum ada yang tersimpan.";
  else { pesan(`${T.length} catatan tersimpan, ${rb(pcs)} pcs`); S.galat = awas.length ? "Tersimpan, tapi periksa: " + awas.join(" ") : ""; }
  cuGambar_();
}
/** "Daftarkan saja, belum dipotong": satu roll utuh lewat kiriman roll utuh mesin lama. Isian kartu roll utuh (menu) disimpan dulu, lalu dikembalikan. */
async function daftarkan() {
  const k = S.k, d = k.d, lama = CR.utuh; k.galat = ""; k.coba = false; if (crSibuk_()) return;
  CR.utuh = { buka: false, baris: [{ uid: "cu-utuh", noRoll: d.no, panjang: d.pj }], kode: nilaiH("cr-kode"), pesan: null, menyimpan: false };
  const R = crUtuhResolusi_()[0]; if (R.kosong || R.galat.length) { CR.utuh = lama; k.galat = R.kosong ? "Isi dulu nomor dan panjang rollnya." : kata(R.galat[0]); cuGambar_(); return; }
  k.sibuk = true; const janji = crUtuhSimpan_(); cuGambar_(); await janji; const x = CR.utuh && CR.utuh.pesan; CR.utuh = lama; k.sibuk = false;
  if (x && x.ok) { kartuLupa(); if (S.k === k) S.k = null; pesan(`Roll ${String(d.no).trim()} terdaftar, masih utuh`); } else k.galat = /MUNGKIN/.test((x || {}).teks || "") ? "Jawaban server tidak sampai, rollnya mungkin sudah terdaftar. Ketuk lagi tanpa mengubah isinya, tidak akan dobel." : (x && x.teks) || "Tidak tersimpan. Coba lagi.";
  cuGambar_();
}
/** Roll yang sudah dipotong ditutup tanpa potongan baru (sisanya jadi bahan End cut). Dikirim ulang dengan angka yang sama = hasilnya sama, jadi aman diulang. */
async function tutupRoll() {
  const k = S.k, d = k.d, o = coba(d); if (o.galat || crSibuk_()) { k.coba = true; return; }
  k.sibuk = true; k.galat = ""; CR.menyimpan = true; S.kemajuan = `Menutup roll ${d.no}...`; cuGambar_();
  try {
    const j = await crKirim_("simpanSisaRoll", { payload: { idPurchaseOrder: CR.po, sisa: [{ idRoll: o.ada.idRoll, sisa: String(d.sisa).trim(), satuan: "m" }], tanggal: d.tgl } });
    if (j.tersimpan !== undefined && Number(j.tersimpan) < 1) throw new Error("rollnya tidak ditemukan di server. Muat ulang data.");
    CR.menyimpan = false; kartuLupa(); if (S.k === k) S.k = null; pesan(`Roll ${o.ada.noRoll} selesai, sisa ${rb(crParse_(d.sisa))} m`); crMuatPO_(false);
  } catch (x) { k.galat = x.jaringan ? "Jawaban server tidak sampai. Ketuk Tutup roll lagi, tidak akan dobel." : "Tidak tersimpan: " + x.message; } finally { CR.menyimpan = false; k.sibuk = false; S.kemajuan = ""; }
  cuGambar_();
}
function tutup(paksa) {
  const k = S.k; if (!k || k.sibuk) return; const tanpa = () => { if (k.j === "ukur") CR.ukurSisa = null; if (k.j === "utuh") CR.utuh = null; if (k.j === "tempel") CR.tempel = null; if (S.k === k) S.k = null; cuGambar_(); };
  if (k.j === "ukur" && CR.ukurSisa) { if (CR.ukurSisa.mengirim) return; if (!paksa && Object.keys(CR.ukurSisa.nilai).some(f => !/tanggal|satuan|putus|tujuan/.test(f) && String(CR.ukurSisa.nilai[f]).trim())) { tanya("Tutup tanpa menyimpan?", "Hasil ukur yang sudah diketik akan hilang.", "Tutup tanpa menyimpan", tanpa); return; } }
  if (k.j === "utuh") { if (crUtuh_().menyimpan) return; if (!paksa && crUtuhAdaIsian_()) { tanya("Tutup tanpa menyimpan?", "Roll yang sudah diketik belum didaftarkan dan akan hilang.", "Tutup tanpa menyimpan", tanpa); return; } }
  if (k.j === "tempel" && !paksa && crEl_("cr-tempel-teks") && crEl_("cr-tempel-teks").value.trim()) { tanya("Tutup tanpa memasukkan?", "Tempelannya belum dimasukkan dan akan hilang.", "Tutup", tanpa); return; }
  if (k.j === "roll" && !paksa && !CR.drafLain && sidikD(k.d) !== k.awal) { if (k.d.asal) tanya("Batalkan ubahan?", `Isian ${k.d.ec ? "End cut" : "roll " + (k.d.no0 || "ini")} kembali seperti sebelum dibuka.`, "Batalkan ubahan", tanpa); else if (berisi(k.d)) tanya("Buang isian ini?", `${k.d.ec ? "End cut" : "Roll " + (String(k.d.no).trim() || "ini")} belum dimasukkan ke daftar.`, "Buang isian", () => { kartuLupa(); tanpa(); }); else { kartuLupa(); tanpa(); } return; }
  tanpa();
}
function gantiWarna(v) {
  if (v === CR.kw || crSibuk_()) return; CR.utuh = null; S.penuh = S.bukaPenuh = S.rgSemua = false; S.fil = "semua"; S.galat = ""; S.kode = false;
  const a = ingat.baca(K_WARNA) || {}; delete a[CR.po]; if (v) a[CR.po] = v; const ks = Object.keys(a); if (ks.length > 60) delete a[ks[0]]; ingat.tulis(K_WARNA, a);
  const s = crEl_("cr-kw"); s.value = v; s.dispatchEvent(new Event("change"));   // penangan kotak lama yang mengganti keadaannya; gambarnya ikut lewat cuForm_ dan cuLaporan_
}
function gantiRupa(lama) {
  try { if (lama) localStorage.setItem(K_RUPA, "lama"); else localStorage.removeItem(K_RUPA); } catch (x) { pesan("Peramban ini tidak mengizinkan menyimpan pilihan tampilan."); return; }
  S.k = null; S.menu = false; cuGambarKartu_(); rupa_(); CR.ukurSisa = null; CR.utuh = null; CR.pesan = null;
  if (!lama) CR.baris = CR.baris.filter(b => b.status !== "ok" && !crBarisKosong_(b)); if (CR.konteks && CR.lap) { crRenderPilihKw_(); crRenderForm_(); crRenderLaporan_(); } else if (!lama) cuGambar_(); window.scrollTo(0, 0);
}
/* aksi yang mengembalikan false tidak menggambar ulang */
const AK = {
  menu: () => { S.menu = !S.menu; }, ganti: () => { if (crSibuk_()) return false; S.pilih = true; S.cari = ""; window.scrollTo(0, 0); }, batalGanti: () => { S.pilih = false; }, w: v => { gantiWarna(v); return false; }, fil: v => { S.fil = v; S.penuh = false; }, penuh: () => { S.penuh = true; }, bukaPenuh: () => { S.bukaPenuh = true; }, rg: () => { S.rgSemua = !S.rgSemua; }, kode: () => { S.kode = true; }, galatT: () => { S.galat = ""; },
  po: v => { if (v === CR.po) { S.pilih = false; return; } if (crSibuk_()) return false; CR.utuh = null; crPoPilih_(v); return false; }, ulang: () => { if (!S.daftarSiap) { S.galatMuat = ""; crMuatDaftarPO_(); } else if (CR.konteks && CR.lap) { S.galatMuat = ""; crMuatPO_(false); } else { S.galatMuat = ""; crPilihPO_(CR.po); } },
  muat: () => { S.menu = false; if (!crSibuk_()) crMuatPO_(false); }, lama: () => { if (crSibuk_()) return false; gantiRupa(true); return false; }, baruR: () => { gantiRupa(false); return false; },
  satuan: v => { if (v === sat() || CR.drafLain || crSibuk_()) return false; const ya = () => { crDrafHapus_(); kartuLupa(); CR.satuanPilih[CR.kw] = v; CR.baris = []; CR.ujiForm = null; CR.utuh = null; crRenderForm_(); }; if (crAdaIsian_()) tanya("Ganti satuan?", "Isian yang belum disimpan akan dibuang, karena angkanya dalam satuan lain.", "Buang dan ganti", ya); else ya(); return false; },
  baru: () => { bukaRoll(teruskan(d => !d.ec && !d.tetap) || kartuBaru(), '[data-i="f.no"]'); }, ec: () => { bukaRoll(teruskan(d => d.ec) || kartuBaru({ ec: true }), '[data-i="f.lap.0.l"]'); }, sambung: () => { const d = kartuPutus(); if (d) bukaRoll(d); }, lanjut: v => { const r = rollId(v); if (r) bukaRoll(teruskan(d => d.tetap && crNorm_(d.no) === crNorm_(r.noRoll)) || kartuBaru({ no: String(r.noRoll), no0: String(r.noRoll), tetap: true }), '[data-i="f.lap.0.l"]'); },
  ubah: v => { if (crSibuk_() || CR.drafLain) return false; const k = tunggu().find(x => x.id === v); if (k) bukaRoll(kartuDari(k)); }, rinci: v => { bukaK("rinci", { v }); }, rinciEc: () => { bukaK("ec"); }, koreksi: v => { crKoreksiBuka_(v); return false; },
  sls: v => { const d = S.k.d; d.sls = v === "1"; if (v === "0") d.sisa = ""; S.k.galat = ""; kartuIngat(d); cuGambarKartu_(); const x = v === "1" && $('#cu-lapis [data-i="f.sisa"]'); if (x) x.focus(); return false; }, tgB: () => { S.k.d.btg = true; }, semuaM: () => { S.k.d.semua = true; },
  masuk: () => { if (S.k.sibuk) return false; if (coba(S.k.d).tutup) { tutupRoll(); return false; } if (masukkan()) S.k = null; },
  lagi: () => { const d = S.k.d, no = String(d.no).trim(); if (coba(d).tutup) { tutupRoll(); return false; } if (!masukkan()) return; bukaRoll(kartuBaru({ tgl: d.tgl, lot: d.lot }), '[data-i="f.no"]'); pesan(`Roll ${no} masuk, ${tunggu().length} belum disimpan`); },
  hapus: () => { const k = S.k, d = k.d; tanya("Hapus isian ini?", `${d.ec ? "End cut" : "Roll " + (d.no0 || "ini")} belum disimpan, jadi yang dihapus hanya isiannya di perangkat ini.`, "Hapus isian", () => { if (crSibuk_() || CR.drafLain) return; const a = new Set(d.asal); CR.baris = CR.baris.filter(b => !a.has(b.uid)); crDrafSimpan_(); S.galat = ""; if (S.k === k) S.k = null; cuGambar_(); }); return false; },
  daftar: () => { daftarkan(); return false; }, simpan: () => { simpan(); return false; }, buangSemua: () => { tanya("Buang semua isian?", `${tunggu().length} isian yang belum disimpan akan dihapus dari perangkat ini.`, "Buang semua", () => { if (crSibuk_() || CR.drafLain) return; crDrafHapus_(); crKepalaLepas_(); CR.baris = []; CR.pesan = null; S.galat = ""; crRenderForm_(); }); return false; },
  segarDraf: () => { S.galat = ""; S.k = null; crDrafSegarkan_(); return false; }, ukur: () => { if (!(grup() || {}).ukurSisa) CR.ukurSisa = { k: CR.kw, nilai: {}, mengirim: false }; bukaK("ukur"); }, tempel: () => { if (CR.drafLain) { S.menu = false; return; } bukaK("tempel"); }, utuhB: () => { bukaK("utuh"); },
  luar: (v, t, ev) => { if (ev.target !== t || !S.k || S.k.j === "roll" && sidikD(S.k.d) !== S.k.awal || S.k.j === "tempel" || S.k.j === "utuh" && crUtuhAdaIsian_() || S.k.mode === "isi") return false; tutup(true); return false; }, tutup: () => { tutup(false); return false; }
};

let terpasang = false;
function pasangPendengar() {
  if (terpasang) return; terpasang = true; const diSini = t => t && t.closest && t.closest(".cu-app");
  let turun = null; document.addEventListener("pointerdown", ev => { turun = ev.target; }, true);
  document.addEventListener("click", ev => {
    const q = ev.target; if (!q.closest) return; const a = q.closest("a"), t = q.closest("[data-cu]"), w = diSini(q);
    if (w && q.closest("#cr-tempel-masuk")) { if (!CR.tempel) { const n = tunggu().length; CR.pesan = null; S.k = null; cuGambar_(); pesan(`${n} isian menunggu. Periksa yang bertanda, lalu simpan.`); } return; }
    if (w && q.closest("#cr-tempel-tutup")) { S.k = null; cuGambar_(); return; }
    if (w && w.id === "cu-lapis" && S.k && S.k.j === "ukur" && !(t && (t.dataset.cu !== "luar" || t === q))) { crUkurSisaKlik_(ev); return; }
    if (w && w.id === "cu-app" && q.closest(".cu-uji")) { crFormKlik_(ev); return; }
    if (a && w) { if (S.menu) { S.menu = false; setTimeout(cuGambarLayar_, 0); } return; }
    if (!t || !w && !t.closest(".cu-balik") || t.disabled) { if (S.menu && !q.closest(".cu-mnu")) { S.menu = false; cuGambarLayar_(); } return; }
    if (t.dataset.cu === "luar" && turun !== t) return;   // jari turun di dalam kartu lalu bergeser keluar: bukan ketukan di luar
    if (t.dataset.cu !== "menu") S.menu = false; if (AK[t.dataset.cu](t.dataset.v, t, ev) !== false) cuGambar_();
  });
  document.addEventListener("input", ketik); document.addEventListener("change", ketik);
  document.addEventListener("keydown", ev => {
    if (!diSini(ev.target) && ev.target !== document.body) return;
    if (ev.key === "Escape" && S.k && !document.querySelector("dialog[open], #cr-koreksi-latar") && !(window.RJD_CARI && window.RJD_CARI.buka)) { tutup(false); return; }
    if (ev.key !== "Enter" || ev.isComposing || !S.k || S.k.j !== "roll" || !/^INPUT$/.test(ev.target.tagName)) return;   // Enter = kotak berikutnya; sesudah kotak terakhir pindah ke tombolnya
    ev.preventDefault(); const K = [...document.querySelectorAll("#cu-lapis .cu-bd input")].filter(x => !x.disabled && x.type !== "date"), n = K[K.indexOf(ev.target) + 1] || $('#cu-lapis [data-cu="lagi"]') || $('#cu-lapis [data-cu="masuk"]'); if (n) { n.focus(); if (n.select) n.select(); }
  });
  let lb = tata(); addEventListener("resize", () => { const x = tata(); if (lb !== x) { lb = x; cuGambar_(true); } });
  const v = window.visualViewport, ukur = () => { const w = $("#cu-lapis"); if (w) { w.style.setProperty("--cu-t", Math.round(v.height) + "px"); w.style.setProperty("--cu-y", Math.round(v.offsetTop) + "px"); } }; if (v) { ukur(); v.addEventListener("resize", ukur); v.addEventListener("scroll", ukur); }
}
function ketik(ev) {
  const t = ev.target; if (!t.closest || !t.closest(".cu-app")) return;
  if (t.closest("#cu-lapis") && S.k && S.k.j === "ukur") { crUkurSisaKetik_(ev); return; } if (t.closest(".cu-uji")) { if (ev.type === "input") crFormKetik_(ev); return; }
  if (ev.type === "change" && t.tagName === "INPUT" && t.type !== "date") return;   // sudah ditangani waktu diketik; change datang saat jari turun di tombol lain, dan menggambar ulang di situ menelan ketukannya
  const p = t.dataset.i; if (!p) return; const a = p.split(".");
  if (p === "s.cari") { S.cari = t.value; const x = $('#cu-app [data-h="po"]'); if (x) x.innerHTML = daftarOrder(); return; }
  if (p === "s.kw") { if (ev.type === "change") gantiWarna(t.value); return; }
  if (a[0] === "h") { const x = crEl_("cr-" + a[1]); if (x) { x.value = t.value; crDrafSimpan_(); } return; }
  if (a[0] !== "f" || !S.k || S.k.j !== "roll" || S.k.sibuk) return; const d = S.k.d; S.k.galat = "";
  if (a[1] === "lap") d.lap[Number(a[2])][a[3]] = t.value; else if (a[1] === "tgl") { if (!t.value) return; d.tgl = t.value; } else d[a[1]] = t.value;
  kartuIngat(d); if (a[1] === "lot" || a[3] === "m") cuGambarKartu_(); else segarkan();
}

/* ---------- yang dipanggil simpro-cutting.js ---------- */
function rupa_() {
  const isi = crEl_("cr-isi"); if (!isi) return; const a = aktif(); document.body.classList.toggle("cu-baru", a);
  let w = $("#cu-app"), b = $("#cu-balik"); if (!w) { w = document.createElement("div"); w.id = "cu-app"; w.className = "cu-app"; isi.insertBefore(w, isi.firstChild); }
  [["cu-lapis", ""], ["cu-pesan", "status"]].forEach(x => { if (document.getElementById(x[0])) return; const k = document.createElement("div"); k.id = x[0]; k.className = "cu-app"; if (x[1]) k.setAttribute("role", x[1]); document.body.appendChild(k); });
  if (a) { if (b) b.remove(); return; } w.innerHTML = "";
  if (!b) { b = document.createElement("div"); b.id = "cu-balik"; b.className = "cu-balik"; b.innerHTML = 'Tampilan lama (tabel). <button type="button" data-cu="baruR">Pakai tampilan baru</button>'; isi.insertBefore(b, isi.firstChild); }
}
window.cuAktif_ = aktif;
window.cuPasang_ = function () { rupa_(); pasangPendengar(); const w = $("#cu-app"); ["click", "auxclick", "contextmenu"].forEach(n => w.addEventListener(n, crMarkerKlik_)); cuGambar_(); };
/** Pengganti crRenderForm_: memulihkan draf, membekukan tanggal, lalu menggambar. */
window.cuForm_ = function () {
  perabot_();
  if (crKwAktif_() && crMarkerCocok_().length) {
    CR.baris = CR.baris.filter(b => b.status === "ok" || !crBarisKosong_(b)); if (!CR.baris.length) crDrafPulih_(); CR.kolomLot = kg() && crUjiAktif_().length > 1;
    const k = CR.drafKepala; CR.drafKepala = null; if (k) { CR.kepalaDraf = !k.kosong; crEl_("cr-tanggal").value = k.tanggal || crHariIni_(); crEl_("cr-kode").value = k.kode; crEl_("cr-catatan").value = k.catatan; }
    bekukan_();
  }
  const p = CR.pesan; if (p && !CR.menyimpan && !S.kemajuan) { CR.pesan = null; if (!CR.drafLain) cuPesan_(p.teks, p.ok); }   // mis. uji gramasi tersimpan: pesannya dititipkan ke gambar ulang berikutnya
  crKwLabelSegarkan_(); cuGambar_(true);
};
window.cuLaporan_ = function () { crEl_("cr-laporan").innerHTML = ""; cuGambar_(true); };
/** Kartu roll utuh mesin lama hanya digambar selagi dipinjam kartu "Daftarkan roll utuh". */
window.cuUtuh_ = () => !!(S.k && S.k.j === "utuh" && $("#cu-utuh #cr-utuh"));
window.cuPo_ = function () { S.pilih = false; S.k = null; S.menu = S.penuh = S.bukaPenuh = S.kode = S.rgSemua = false; S.fil = "semua"; S.galat = S.galatMuat = ""; if (CR.po) ingat.tulis(K_ORDER, { a: [CR.po].concat(((ingat.baca(K_ORDER) || {}).a || []).filter(x => x !== CR.po)).slice(0, 4) }); cuGambar_(); };
window.cuDaftar_ = function () { S.daftarSiap = true; cuGambar_(true); };
window.cuMuat_ = function (teks) { S.galatMuat = String(teks || "").replace(" Pilih PO di kotak di atas.", " Pilih order di bawah.").replace(/ (Muat ulang halaman untuk mencoba lagi|Pilih PO-nya lagi untuk mencoba)\.$/, ""); cuGambar_(true); };
/** Kabar dari mesin lama: kemajuan simpan, koreksi, ukur sisa, uji gramasi. Kalimat akhir Simpan disusun simpan() sendiri. */
window.cuPesan_ = function (teks, ok) {
  if (CR.menyimpan) { S.kemajuan = teks; const x = $("#cu-app .cu-melekat [role=status]"); if (x) x.textContent = teks; return; }
  if (S.kemajuan) return; CR.pesan = null; if (S.k && S.k.j === "ukur" && S.k.mode === "isi" && !CR.ukurSisa) { S.k = null; cuGambarKartu_(); } if (ok) pesan(teks); else { S.galat = teks; cuGambar_(true); }
};
/** Warna yang terakhir dibuka untuk order ini di perangkat ini. */
window.cuWarna_ = () => aktif() ? String((ingat.baca(K_WARNA) || {})[CR.po] || "") : "";
})();
