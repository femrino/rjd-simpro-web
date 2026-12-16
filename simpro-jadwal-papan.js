/* ============================================================
   SIMPRO -- simpro-jadwal-papan.js (16 Des 2026; keputusan Femri: "Pilih B, setuju tanggal merah bawaannya masuk")
   Rupa baru halaman Jadwal Produksi: tab Hari ini, Order, Bagian; kartu Jadwalkan / Ubah untuk semua tahap satu order; kalender libur & lembur.

   PEMBAGIAN KERJA. Login, muat data, snapshot, kotak peringatan, antrean lama, dan order rencana cepat tetap milik simpro-jadwal.js. Berkas ini
   dimuat SEBELUMNYA dan hanya menggambar JM_DATA + mengirim simpanJadwalBanyak (jadwal-papan.gs). simpro-jadwal.js memanggil ke sini lewat
   jdAktif_, jdGambar_, jdGantiTab_, jdGalatMuat_, jdPesan_, jdBalik_; semuanya dijaga typeof, jadi tanpa berkas ini halamannya jatuh ke tampilan lama.
   "Tampilan lama" (matriks per tahap, Fokus, cetak) dibuka dari kaki halaman; pilihannya diingat per perangkat (jd_tampilan_lama).

   Semua nama di dalam IIFE; kelas dan id berawalan jd-. Hari dihitung sebagai nomor urut (ix), bukan Date, supaya zona waktu tidak ikut campur.

   YANG DISIMPULKAN, BUKAN DICATAT (sheet jadwal tidak punya kolom "selesai"):
     - tahap tanpa laporan harian (Pola, Sampel, Bahan) dianggap selesai begitu tanggal rencananya lewat;
     - tahap berlaporan (Cutting, Interlining, Sewing, Finishing) dinilai dari laporan terakhirnya, lihat selesaiKah();
     - output laporan harian BUKAN pcs barang, jadi tidak pernah dipakai menghitung persen.
   Hari kerja: Senin-Sabtu termasuk tanggal merah, Minggu libur, kecuali tanggal yang dinyatakan lain di SD Kalender Produksi. Line atau bagian yang
   mengirim laporan harian di hari libur dihitung masuk hari itu, walau tidak ada yang mencatatnya di kalender.
   ============================================================ */
(function () {
"use strict";
const KUNCI_LAMA = "jd_tampilan_lama", TK = 99999;   // TK = order tanpa tanggal kirim: jauh sekali, jadi tidak pernah "telat"
const rb = n => Number(n).toLocaleString("id-ID"), e = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const P = { cari: ["M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14", "M20 20l-4-4"], bawah: ["M6 9l6 6l6-6"], kanan: ["M9 6l6 6l-6 6"], kiri: ["M15 6l-6 6l6 6"], tutup: ["M6 6l12 12", "M18 6L6 18"], tambah: ["M12 5v14", "M5 12h14"], kurang: ["M6 12h12"],
  saring: ["M4 7h16", "M7 12h10", "M10 17h4"], kal: ["M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1", "M4 10.5h16", "M8.5 3.5v4", "M15.5 3.5v4"], centang: ["M5 12.5l4.5 4.5L19 7.5"] };
const ik = (n, u = 18, w = 2) => `<svg aria-hidden="true" width="${u}" height="${u}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${P[n].map(d => `<path d="${d}"/>`).join("")}</svg>`;
const bendera = '<svg class="jd-bdr" aria-hidden="true" viewBox="0 0 12 16" width="10" height="14"><path d="M1.2 0v16" stroke="currentColor" stroke-width="2.2"/><path d="M1.2 1H12L9 4.5L12 8H1.2z" fill="currentColor"/></svg>';
const L = () => innerWidth >= 1000;

/* ---------- hari sebagai nomor urut sejak Senin 2 November 2026 ---------- */
const E0 = Date.UTC(2026, 10, 2), mod = (a, b) => ((a % b) + b) % b, HR = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"], HP = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
const BL = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"], BP = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const ix = s => { const [y, m, d] = String(s).slice(0, 10).split("-").map(Number); return Math.round((Date.UTC(y, m - 1, d) - E0) / 864e5); };
const dt = i => new Date(E0 + i * 864e5), tg = i => dt(i).getUTCDate() + " " + BL[dt(i).getUTCMonth()], hr = i => HR[mod(i, 7)], sen = i => i - mod(i, 7), isoI = i => dt(i).toISOString().slice(0, 10), hrTg = i => `${hr(i)} ${tg(i)}`;
let HI = 0;
const lagi = i => i - HI, jarak = n => n === 0 ? "hari ini" : n === 1 ? "besok" : n > 0 ? n + " hari lagi" : "lewat " + -n + " hari", besar = t => t ? t[0].toUpperCase() + t.slice(1) : "";
const T = { pola: ["Pola & Marker", "Pola"], sampel: ["Sampel", "Smp"], bahan: ["Bahan", "Bhn"], cut: ["Cutting", "Cut"], int: ["Interlining", "Int"], sew: ["Sewing", "Sew"], fin: ["Finishing", "Fin"] }, UR = Object.keys(T);
const NAMA = { pola: "Pola & Marker", sampel: "Sampel", bahan: "Pengadaan Bahan", cut: "Cutting", int: "Interlining", sew: "Sewing", fin: "Finishing" };   // nama tahap di sheet (TAHAP_JADWAL)
const KE = Object.fromEntries(Object.entries(NAMA).map(([k, v]) => [v, k])), KIRIM = "Pengiriman";
const LAMA0 = { pola: 2, sampel: 2, bahan: 2, interlining: 2, cuttingPerHari: 300, finishingPerHari: 200, finishingMin: 2, sewingTanpaKapasitas: 45 };   // cadangan; yang berlaku dikirim server (JP_LAMA)
const D = { order: [], belum: [], line: [], kal: {}, merah: {}, lapor: {}, lama: LAMA0 };
const line = id => D.line.find(l => l.id === id), ln = id => (line(id) || { n: id || "tanpa line" }).n, lp = id => ln(id).replace(/^Line[ -]+(?=\S)/i, ""), namaB = b => T[b] ? T[b][0] : ln(b);
const ord = id => D.order.find(o => o.id === id) || D.belum.find(o => o.id === id), tkrm = o => o.k === TK;

/* ---------- hari kerja; bisa per line atau bagian ---------- */
/** D.kal[hari] = { j: "libur" | "semua" | "sebagian", b: [line atau bagian yang masuk] }; D.lapor[hari] = yang mengirim laporan harian hari itu */
const bg = x => x.l || x.t, mgg = i => mod(i, 7) === 6;
const kerja = (i, b) => { const k = D.kal[i]; return (!!b && (D.lapor[i] || []).includes(b)) || (k ? k.j === "semua" || (k.j === "sebagian" && k.b.includes(b)) : !mgg(i)); };
const hk = (a, z, b) => { let n = 0; for (let i = a; i <= z; i++) if (kerja(i, b)) n++; return n; }, selisih = (a, z, b) => z >= a ? hk(a + 1, z, b) : -hk(z + 1, a, b);
/** n hari kerja sesudah hari i (sebelumnya kalau n negatif); masuk = hari itu sendiri atau hari kerja terdekat; sampai = hari terakhir pekerjaan selama lm hari kerja */
const geser = (i, n, b) => { for (let z = Math.abs(n), j = 0; z > 0 && j < 900; j++) { i += n < 0 ? -1 : 1; if (kerja(i, b)) z--; } return i; };
const masuk = (i, b, d = 1) => kerja(i, b) ? i : geser(i, d, b), sampai = (m, lm, b) => geser(masuk(m, b), lm - 1, b), lamaX = x => Math.max(1, hk(x.m, x.s, bg(x)));

/* ---------- dari jawaban server ke bentuk layar ini ---------- */
const DIAM = 4;   // hari kerja tanpa laporan sebelum dianggap berhenti; sama dengan JM_AMBANG_MANDEK_HARI
const rapi = v => String(v || "").trim().toLowerCase().replace(/\s+/g, " "), punya = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
/** Hari laporan Sewing satu line: lewat operatornya (perLine), atau lokasinya kalau server tidak mengenal line itu. Cermin jmRealisasiBaris_. */
const lapLine = (t, l) => !t ? null : t.perLine && punya(t.perLine, l.id) ? t.perLine[l.id] : rapi(l.lok) && t.perLokasi ? t.perLokasi[rapi(l.lok)] : null;
const hariDari = o => Object.keys(o || {}).map(ix).filter(i => i <= HI).sort((a, b) => a - b);
/**
 * Selesai atau belum, disimpulkan. Tanpa laporan harian: selesai kalau rencananya sudah lewat. Berlaporan:
 *   - rencana lewat, sudah sehari kerja penuh tanpa laporan, dan tidak pernah lapor sesudah tanggal selesainya;
 *   - atau berhenti lapor DIAM hari kerja dan rencananya lewat / tahap sesudahnya sudah jalan;
 *   - tidak pernah lapor sama sekali: hanya kalau rencananya lewat DAN tahap sesudahnya, atau baris lanjutan tahap yang sama (lj), sudah jalan. Kalau tidak, itu "belum mulai".
 */
function selesaiKah(o, x) {
  if (o.x) return 1; const lewat = x.s < HI; if (!x.p) return lewat ? 1 : 0;
  const lanjut = x.lj || UR.slice(UR.indexOf(x.t) + 1).some(t => o.lt[t]);
  if (!x.lap) return lewat && lanjut ? 1 : 0;
  const diam = hk(x.lap[1] + 1, HI - 1, bg(x));
  return (lewat && diam >= 1 && x.lap[1] <= x.s) || (diam >= DIAM && (lewat || lanjut)) ? 1 : 0;
}
const isiBar = b => ({ id: b.id || "", t: KE[b.tahap], m: ix(b.mulai), s: ix(b.selesai), l: b.tahap === "Sewing" ? b.line : "", q: Number(b.qty) || 0, q0: Number(b.qty) || 0, sub: b.sub || "", ket: b.keterangan || "", ti: b.id ? 0 : 1, lap: null, sd: 0 });   // ti = baris lama tanpa ID di sheet: tampil, tapi tidak bisa diubah dari sini
function susunData(J) {
  const kini = new Date(), lokal = [kini.getFullYear(), String(kini.getMonth() + 1).padStart(2, "0"), String(kini.getDate()).padStart(2, "0")].join("-");
  HI = ix(JM_DARI_SNAPSHOT || !J.hariIni ? lokal : J.hariIni);   // data tersimpan bisa dari kemarin: "hari ini"-nya jangan ikut kemarin
  D.lama = Object.assign({}, LAMA0, J.lama || {});
  D.line = (J.lines || []).map(l => ({ id: l.idLine, n: l.namaLine || l.idLine, kap: Number(l.kapasitas) || 0, lok: l.lokasi || "", aktif: l.aktif !== false, smp: /sampel/i.test((l.jenis || "") + " " + (l.namaLine || "")) }));
  const perHari = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [ix(k), v]));
  D.merah = perHari(J.merah); D.kal = Object.fromEntries(Object.entries(J.kalender || {}).map(([k, v]) => [ix(k), { j: v.j, b: (v.b || []).map(b => KE[b] || b) }]));
  const R = J.realisasi || {}, adaLap = !!(R.info && R.info.aktif), sumber = (R.tahapSumber || []).map(t => KE[t]).filter(Boolean), per = Object.assign({}, J.realisasiAktif || {}, R.per || {});
  D.lapor = {}; const catat = (b, o) => hariDari(o).forEach(i => { const a = D.lapor[i] = D.lapor[i] || []; if (!a.includes(b)) a.push(b); });
  Object.values(per).forEach(p => Object.entries(p || {}).forEach(([tahap, t]) => { const k = KE[tahap]; if (k === "sew") D.line.forEach(l => catat(l.id, lapLine(t, l))); else if (k) catat(k, t.hari); }));

  const item = {}, bar = {}; (J.items || []).concat(J.itemAktif || []).forEach(it => { if (it && it.kunci) item[it.kunci] = it; });
  (J.bar || []).forEach(b => { if (!b.menunggu) (bar[b.item] = bar[b.item] || []).push(b); });
  const nama = {}; Object.values(item).forEach(it => { const k = rapi(it.artikel); (nama[k] = nama[k] || new Set()).add(rapi(it.style)); });
  const buat = it => {
    const a = String(it.artikel || "").trim(), st = String(it.style || "").trim(), r = per[it.kunci] || {}, lt = {};
    sumber.forEach(t => { const h = hariDari((r[NAMA[t]] || {}).hari); if (h.length) lt[t] = [h[0], h[h.length - 1]]; });
    return { id: it.kunci, po: it.po, n: !a ? st || it.po : st && nama[rapi(a)].size > 1 && !rapi(a).includes(rapi(st)) ? a + " " + st : a, y: st, c: it.namaKlien || it.idKlien || "Tanpa klien", q: Number(it.qtyPo) || 0, k: /^\d{4}-\d{2}-\d{2}/.test(it.deadline || "") ? ix(it.deadline) : TK,
      r: it.jenis === "rencana" ? 1 : 0, x: it.keadaan === "selesai" ? 1 : 0, th: it.tahapSaatIni || "", a: [], kr: [], lt, rl: r };
  };
  D.order = []; D.belum = [];
  Object.values(item).forEach(it => {
    if (it.keadaan === "batal") return; const o = buat(it), bb = bar[it.kunci] || [];
    o.kr = bb.filter(b => b.tahap === KIRIM).map(isiBar).sort((p, q) => p.m - q.m); o.a = bb.filter(b => KE[b.tahap]).map(isiBar).sort((p, q) => UR.indexOf(p.t) - UR.indexOf(q.t) || p.m - q.m || p.s - q.s);
    if (o.a.length) D.order.push(o); else if (it.aktif) D.belum.push(o); else return;
    const sw = o.a.filter(x => x.t === "sew"), kosong = sw.filter(x => !x.q), sisa = Math.max(0, o.q - sw.reduce((s, x) => s + x.q, 0));
    kosong.forEach((x, i) => { x.qd = 1; x.q = Math.floor(sisa / kosong.length) + (i < sisa % kosong.length ? 1 : 0); });   // jumlah yang tidak diisi = sisa ordernya dibagi rata; tidak pernah ditulis balik ke sheet
    const grup = {}; o.a.forEach(x => { x.p = adaLap && sumber.includes(x.t) && !(x.l && (line(x.l) || {}).smp) ? 1 : 0; (grup[x.t + "|" + x.l] = grup[x.t + "|" + x.l] || []).push(x); });
    Object.values(grup).forEach(g => {
      const x0 = g[0]; let h = x0.t === "sew" ? hariDari(lapLine(o.rl.Sewing, line(x0.l) || { id: x0.l })) : hariDari((o.rl[NAMA[x0.t]] || {}).hari);
      if (!h.length && x0.t === "sew" && sw.length === 1 && o.lt.sew && !(line(x0.l) || {}).smp) { const lain = D.line.filter(l => hariDari(lapLine(o.rl.Sewing, l)).length); x0.lx = lain.length === 1 ? lain[0].n : "line lain"; h = hariDari(o.rl.Sewing.hari); }   // dikerjakan di line yang bukan rencananya
      h.forEach(i => { const x = g.filter(z => z.m <= i).pop() || x0; x.lap = x.lap ? [x.lap[0], i] : [i, i]; });   // laporan sesudah lanjutan dimulai = milik lanjutannya
      g.forEach((x, i) => { if (!x.lap && g.slice(i + 1).some(z => z.lap)) x.lj = 1; });
    });
  });
  D.order.forEach(o => o.a.forEach(x => { x.sd = selesaiKah(o, x); }));
  const masih = r => hk(r[1] + 1, HI - 1, "") < DIAM;   // laporannya belum berhenti
  D.belum.forEach(o => {
    const t = UR.slice().reverse().find(z => o.lt[z]), dr = UR.find(z => o.lt[z] && masih(o.lt[z])) || t;   // dr = tahap paling awal yang masih jalan: order besar dijahit sambil di-finishing
    o.f = (t === "fin" || /^(finishing|packing)/i.test(o.th)) && !(dr && dr !== "fin") ? 1 : 0; if (!t) return;
    const l = o.lt.sew && (t === "sew" || masih(o.lt.sew)) ? D.line.map(z => [z.id, hariDari(lapLine(o.rl.Sewing, z)).length]).filter(z => z[1]).sort((a, b) => b[1] - a[1])[0] : null; o.jl = { t, dr, lap: o.lt[t], l: l ? l[0] : "" };
  });
  /* Yang dikerjakan menurut laporan harian tetapi tidak ada di jadwal: order yang belum dijadwalkan, atau line dan tahap di luar jadwalnya. Tanpa ini line yang
     penuh pekerjaan disebut "kosong" (data asli 16 Des 2026: tujuh order jalan tanpa jadwal, semua line tampak menganggur). */
  D.jalan = D.order.concat(D.belum).filter(o => !o.x).flatMap(o => sumber.flatMap(t => {
    const r = o.rl[NAMA[t]]; if (!r) return [];
    return (t === "sew" ? D.line.map(l => [l.id, hariDari(lapLine(r, l))]) : [["", hariDari(r.hari)]]).filter(([l, h]) => h.length && !o.a.some(x => x.t === t && x.l === l))
      .map(([l, h]) => { const lap = [h[0], h[h.length - 1]]; return { id: "", t, l, m: lap[0], s: lap[1], lap, hr: new Set(h), q: 0, q0: 0, sub: "", ket: "", p: 1, sd: masih(lap) ? 0 : 1, tj: 1, o, v: o.id }; });
  }));
  ingat.clear(); ingatBag.clear();
}

/* ---------- keadaan satu order: satu kalimat, dihitung dari jadwal dan laporan harian ---------- */
const mundur = x => x.sd || x.tj ? 0 : x.lap ? hk(x.s + 1, HI - 1, bg(x)) : x.p ? hk(x.m, HI - 1, bg(x)) : 0;
const diamX = x => x.lap && !x.sd && !x.tj && x.s >= HI ? hk(x.lap[1] + 1, HI - 1, bg(x)) : 0;
function ked(o) {
  if (o.x) return { j: "selesai", t: "Sudah selesai dikirim" };
  const jl = o.a.filter(x => !x.sd); let g = 0, akhir = -TK, biang = null;
  UR.forEach(t => { const a = jl.filter(x => x.t === t); a.forEach(x => { const m = mundur(x); if (m && (!biang || m > mundur(biang))) biang = x; akhir = Math.max(akhir, geser(x.s, Math.max(g, m), bg(x))); }); g = Math.max(g, ...a.map(mundur)); });
  const tl = akhir - o.k;
  if (o.r) return { j: "rencana", t: "Pengajuan belum disetujui" };
  if (biang) {
    const n = T[biang.t][0], bl = biang.lap ? `${n} belum selesai` : `${n} belum mulai`;
    if (o.k < HI) return { j: "telat", t: bl, g, b: biang };
    if (tl > 0) return { j: "telat", t: `${bl}, kirim bisa mundur ${tl} hari`, g, b: biang };
    return { j: "awas", t: `${n} mundur ${g} hari${tkrm(o) ? "" : ", kirim masih aman"}`, g, b: biang };
  }
  if (tl > 0) return { j: "telat", t: `Rencana selesai ${tg(akhir)}, ${tl} hari sesudah kirim`, g: 0 };
  const dm = jl.filter(x => diamX(x) >= DIAM).sort((p, q) => diamX(q) - diamX(p))[0]; if (dm) return { j: "awas", t: `${T[dm.t][0]} tanpa laporan ${diamX(dm)} hari`, g: 0 };
  if (!jl.length) return { j: o.k < HI ? "telat" : "aman", t: /^packing/i.test(o.th) ? "Sedang packing dan kirim" : "Semua tahap selesai, belum dikirim", g: 0 };
  const kini = jl.filter(x => x.m <= HI || x.lap).pop(), nanti = jl[0];
  return { j: "aman", t: kini ? kini.m > HI ? `${T[kini.t][0]} sudah mulai lebih awal` : `${T[kini.t][0]}, hari ke-${hk(kini.m, Math.min(HI, kini.s), bg(kini)) || 1} dari ${lamaX(kini)}` : `${T[nanti.t][0]} mulai ${nanti.m === HI + 1 ? "besok" : tg(nanti.m)}` };
}
const WR = { telat: "jd-red", awas: "jd-kun", aman: "", rencana: "", selesai: "" };
const pcsHari = x => x.q / lamaX(x), LONGGAR = 1.05;   // lebih sedikit dari 5% tidak ditandai
const PIL = () => { const a = D.line.filter(l => l.aktif && !l.smp && l.kap); return a.length ? a : D.line.filter(l => l.aktif && !l.smp); };   // line yang boleh dipilihkan sendiri
function beban(id, w, kecuali, tambah = []) { return Math.round(D.order.filter(o => o.id !== kecuali && !o.x).flatMap(o => o.a).concat(tambah).filter(x => x.t === "sew" && x.l === id).reduce((s, x) => s + hk(Math.max(x.m, w), Math.min(x.s, w + 6), id) * pcsHari(x), 0)); }
const muatW = (id, w) => (line(id) || { kap: 0 }).kap * hk(w, w + 6, id);
/** kalimat kapan sebuah line kosong. Celah paling sedikit tiga hari kerja sebelum pekerjaan berikutnya disebut, bukan hanya sesudah pekerjaan terakhir: line yang
    menganggur dua minggu lalu dapat satu order di bulan depan bukan "kosong mulai bulan depan". pendek = untuk pilihan yang sempit. */
const tanpaJdw = (b, kecuali) => new Set(D.jalan.filter(x => bg(x) === b && !x.sd && x.v !== kecuali).map(x => x.v)).size;   // order yang jalan di situ tanpa jadwal
function teksKosong(id, kecuali, pendek) {
  const n = tanpaJdw(id, kecuali), [d, t] = celah(id, kecuali, pendek);
  return n && d <= geser(HI, 1, id) ? `${n} ${pendek ? "" : "order "}tanpa jadwal` : t;   // "kosong" hanya dikatakan kalau memang tidak ada yang dikerjakan di situ
}
/** [hari pertama yang kosong, kalimatnya] menurut jadwal saja */
function celah(id, kecuali, pendek) {
  const akhir = kosongMulai(id, kecuali), isi = D.order.filter(o => o.id !== kecuali && !o.x).flatMap(o => o.a).filter(x => x.l === id && !x.sd), pakai = d => isi.some(x => x.m <= d && Math.max(x.s, HI) >= d);
  for (let d = masuk(HI, id); d < akhir;) {
    if (pakai(d)) { d = geser(d, 1, id); continue; }
    let z = d, n = 1, y = geser(d, 1, id); while (y < akhir && !pakai(y)) { z = y; n++; y = geser(y, 1, id); }
    if (y < akhir && n >= 3) return [d, d === HI ? `kosong sampai ${tg(z)}` : `kosong ${tg(d)} \u2013 ${tg(z)}`];
    d = y;
  }
  return [akhir, `kosong${pendek ? "" : " mulai"} ${tg(akhir)}`];
}
const kosongMulai = (id, kecuali) => geser(Math.max(HI, ...D.order.filter(o => o.id !== kecuali && !o.x).flatMap(o => o.a).filter(x => x.l === id && !x.sd).map(x => x.s)), 1, id);

/* ---------- keadaan layar ---------- */
const S = { tab: "hari", h: null, w0: null, atur: false, hk: null, bag: "", klien: "", cari: "", semua: false, md: null, f: null, bl: 0, th: 2026, sibuk: "", urung: null };
const ingat = new Map(), ingatBag = new Map();
/** boleh mengubah = peran boleh menulis DAN servernya sudah punya jadwal-papan.gs (jawabannya membawa `lama`) */
const tulis = () => !!JM_BOLEH_TULIS && !!(JM_DATA && JM_DATA.lama);
const cocok = o => (!S.klien || o.c === S.klien) && (!S.cari.trim() || [o.n, o.po, o.c, o.y].join(" ").toLowerCase().includes(S.cari.trim().toLowerCase()));
const btn = (t, a, v = "", k = "", mati = false) => `<button type="button" class="jd-btn${k ? " " + k.split(" ").map(x => "jd-" + x).join(" ") : ""}" data-jd="${a}" data-v="${e(v)}"${mati ? " disabled" : ""}>${t}</button>`;
/** tombol yang mengirim: terkunci selama ada simpanan yang belum dijawab */
const btnK = (t, a, v = "", k = "") => btn(S.sibuk === a + "|" + v ? "Menyimpan…" : t, a, v, k, !!S.sibuk);

/* ---------- garis waktu ---------- */
function jalur(a) { const J = []; a.slice().sort((p, q) => p.m - q.m || p.s - q.s).forEach(x => { let i = J.findIndex(z => z < x.m); if (i < 0) i = J.length; J[i] = Math.max(x.s, x.e || 0); x.j = i; }); return J.length || 1; }
/** taksiran lebar teks 11,5 px tebal. Nama artikel asli banyak yang HURUF BESAR semua, hampir dua kali lebar huruf kecil */
const lebarT = z => [...z].reduce((s, c) => s + (/[MW]/.test(c) ? 10 : /[A-Z0-9&]/.test(c) ? 7.7 : /[ il.,'()|]/.test(c) ? 3.5 : 6.3), 0);
/** nama utuh, dua kata, satu kata: "KAOS A1" dan "KAOS A2" harus tetap terbaca beda di balok yang pendek */
const namaP = n => { const k = n.split(" "); return [n, k.slice(0, 2).join(" "), k[0]]; };
/** a = [{m, s, e: ujung lewat rencana, t, lap, lb: dari yang panjang ke pendek, v, r}], w0 = hari pertama, n = jumlah hari, px = lebar satu hari */
function garis(a, w0, n, px, kirim, o = {}) {
  const ak = w0 + n - 1, pr = i => +(i / n * 100).toFixed(3) + "%", tl = o.tl || 18, t = a.filter(x => Math.max(x.s, x.e || 0) >= w0 && x.m <= ak), J = jalur(t);
  const kotak = (m, s) => `left:${pr(Math.max(m, w0) - w0)};width:${pr(Math.min(s, ak) - Math.max(m, w0) + 1)}`, muat = (x, lb) => x.lb.find(z => lebarT(z) * (x.v ? 1.08 : 1) + (x.tj ? 12 : 9) <= lb) || "";
  const sebelah = x => { if (x.e || x.s > ak || x.s < w0) return ""; const u = Math.max(x.s, x.lap ? x.lap[1] : 0), b = Math.min(ak + 1, ...t.filter(z => z.j === x.j && z.m > x.m).map(z => z.m), ...(kirim || []).map(k => k.i).filter(i => i > x.s)); return muat(x, (b - u - 1) * px); };
  const isi = t.map(x => {
    const atas = `top:${6 + x.j * (tl + 4)}px;height:${tl}px;`, tutup = x.e && !x.lap ? (x.e - Math.max(x.m, w0) + 1) * px : 0, lb = muat(x, (Math.min(x.s, ak) - Math.max(x.m, w0) + 1) * px - tutup), lu = lb ? "" : sebelah(x), tag = x.v ? "button" : "span", lw0 = x.lap ? x.s + 1 : x.m;
    return (x.s >= w0 ? `<${tag}${x.v ? ' type="button"' : ""} class="jd-b jd-t-${x.t}${x.r ? " jd-rc" : ""}${x.tj ? " jd-tj" : ""}${x.m < w0 ? " jd-ki" : ""}${x.s > ak ? " jd-ka" : ""}${lu ? " jd-lu" : ""}" style="${atas}${kotak(x.m, x.s)}${tutup ? `;padding-left:${Math.round(tutup) + 5}px` : ""}"${x.v ? ` data-jd="${bukaX(x)}" data-v="${e(x.v)}" aria-label="${e(x.lb[0])}, ${x.tj ? "tanpa jadwal, laporan " : ""}${tg(x.m)} sampai ${tg(x.s)}"` : ""}>${e(lb)}${lu ? `<em>${e(lu)}</em>` : ""}</${tag}>` : "")
      + (x.e >= Math.max(lw0, w0) ? `<span class="jd-lw" style="${atas}${kotak(lw0, x.e)}">${x.s < w0 && muat(x, (x.e - w0 + 1) * px - 8) ? `<em>${e(muat(x, (x.e - w0 + 1) * px - 8))}</em>` : ""}</span>` : "")
      + (x.lap && x.lap[1] >= w0 && x.lap[0] <= ak ? `<span class="jd-lp" style="top:${6 + x.j * (tl + 4) + tl - 4}px;${kotak(x.lap[0], x.lap[1])}"></span>` : "");
  }).join("");
  const fl = (kirim || []).filter(k => k.i >= w0 && k.i <= ak).map(k => `<span class="jd-kr ${k.w || ""}" style="left:${pr(k.i - w0)}">${bendera}</span>`).join("");
  const lb = [...Array(n)].map((_, i) => kerja(w0 + i, o.b) ? "" : `<s style="left:${pr(i)};width:${pr(1)}"></s>`).join("");
  return `<div class="jd-gw" style="--mg:${n / 7};height:${J * (tl + 4) + 8}px">${lb}${HI >= w0 && HI <= ak ? `<u style="left:${pr(HI - w0)};width:${pr(1)}"></u>` : ""}${isi}${fl}</div>`;
}
const lbT = x => x.t === "sew" ? ["Sewing " + lp(x.l), "Sewing", "Sew"] : T[x.t];
/** ujung arsiran "lewat dari rencana". Beberapa baris jadwal untuk tahap yang sama yang sama-sama lewat cukup satu arsiran, dari yang paling lama mundur. */
function ujung(a) { const l = {}; a.forEach(x => { const k = [x.t, x.l, x.sub].join("|"); if (mundur(x) && (!l[k] || mundur(x) > mundur(l[k]))) l[k] = x; }); const s = new Set(Object.values(l)); return x => s.has(x) ? HI - 1 : 0; }
/** ketukan pada pekerjaan: yang belum punya jadwal langsung ke kartu Jadwalkan (atau daftarnya, untuk yang hanya boleh melihat) */
const bukaX = x => x.o && !x.o.a.length ? tulis() ? "jadwalkan" : "belum" : "buka";
const barOrder = o => { const u = ujung(o.a); return o.a.map(x => ({ ...x, r: o.r, e: u(x), lb: lbT(x) })); };
/** bendera di garis waktu: kiriman sebagian (pudar) dan tanggal kirim ordernya */
const bend = (o, w) => o.kr.map(x => ({ i: x.m, w: "jd-sbg" })).concat(tkrm(o) ? [] : [{ i: o.k, w: w === undefined ? !o.x && ked(o).j === "telat" ? "jd-red" : "" : w }]);
const sumbu = (w0, n, hari) => `<div class="jd-sb${hari ? " jd-hr" : ""}" style="--mg:${n / 7}">${[...Array(n / 7)].map((_, i) => { const a = w0 + i * 7, ini = HI >= a && HI < a + 7; return `<span class="${ini ? "jd-ini" : ""}">${tg(a)}${hari ? `<em>${HR.map((h, j) => `<i class="${a + j === HI ? "jd-x" : kerja(a + j, "") ? "" : "jd-lb"}">${dt(a + j).getUTCDate()}</i>`).join("")}</em>` : ""}</span>`; }).join("")}</div>`;
function kunci(warna) { const pk = UR.filter(t => D.order.some(o => cocok(o) && (S.semua || !o.x) && o.a.some(x => x.t === t))); return `<div class="jd-kct">${warna ? pk.map(t => `<span><i class="jd-t-${t}"></i>${t === "pola" ? "Pola" : T[t][0]}</span>`).join("") : ""}<span><i class="jd-k1"></i>ada laporan harian</span><span><i class="jd-k2"></i>lewat dari rencana</span>${!warna && D.jalan.some(x => cocok(x.o)) ? '<span><i class="jd-k4"></i>tanpa jadwal</span>' : ""}<span><i class="jd-k3"></i>libur</span>${warna ? `<span>${bendera}tanggal kirim</span>` : ""}</div>`; }
const nMg = () => innerWidth >= 1240 ? 7 : 5;
const lebarApp = () => { const w = document.getElementById("jd-app"); return (w && w.clientWidth) || Math.min(innerWidth, 1440) - 40; };
const lebarGw = () => L() ? lebarApp() - 2 - 200 - 236 : lebarApp() - 2, pxHari = () => lebarGw() / (nMg() * 7);

/* ---------- potongan layar ---------- */
const alat = () => `<div class="jd-alat"><div class="jd-cari">${ik("cari", 16)}<input id="jd-cari" type="search" aria-label="Cari order atau klien" placeholder="Cari order" value="${e(S.cari)}" autocomplete="off"></div><button type="button" class="jd-pil${S.klien || S.semua ? " jd-on" : ""}" data-jd="saring">${ik("saring", 16)}${S.klien ? "Disaring" : "Saring"}</button></div>`;
const batas = i => i < HI ? `seharusnya mulai ${tg(i)}` : i === HI ? "harus mulai hari ini" : `mulai paling lambat ${tg(i)}`;
/** yang belum dijadwalkan; f: 0 = perlu dijadwalkan, 1 = sudah di Finishing atau packing, 2 = pengajuan yang belum disetujui. Hanya yang 0 dihitung di pita.
    Yang tanpa tanggal kirim di belakang, kecuali sesamanya: yang sudah jalan dulu. */
const blm = () => D.belum.filter(cocok).map(o => { const g = baru(o).a.find(x => !x.lap); return { o, f: o.r ? 2 : o.f, m: tkrm(o) ? TK : Math.min(TK, ...baru(o).a.filter(x => !x.lap).map(x => x.m)), t: o.jl && g ? T[g.t][0] : "" }; }).sort((a, b) => a.f - b.f || a.m - b.m || (b.o.jl ? 1 : 0) - (a.o.jl ? 1 : 0) || a.o.n.localeCompare(b.o.n));
const blmTeks = ({ m, t }) => m === TK ? "belum ada tanggal kirim" : t ? t.toLowerCase() + " " + batas(m) : batas(m);
function pita() {
  const a = blm(), b = a.filter(x => !x.f), r = a.filter(x => x.f === 2).length, isi = (t, k) => `<button type="button" class="jd-pita" data-jd="belum"><div>${t}<span>${k}</span></div>${ik("kanan")}</button>`;
  if (b.length) return isi(`${b.length} order belum dijadwalkan`, `${e(b[0].o.n)} ${b[0].m === TK && b[0].o.jl ? "sudah jalan" : blmTeks(b[0])}`);
  return r ? isi(`${r} pengajuan belum dijadwalkan`, "Belum disetujui, boleh direncanakan dulu") : "";
}
/** pertanyaan untuk tanggal merah terdekat yang belum diputuskan, muncul dua minggu sebelumnya */
function pitaTM() { if (!tulis()) return ""; const d = Object.keys(D.merah).map(Number).sort((a, b) => a - b).find(i => i >= HI && i <= HI + 14 && !D.kal[i] && !mgg(i)); return d === undefined ? "" : `<div class="jd-pita jd-tm"><div>${HP[mod(d, 7)]} ${tg(d)}, ${e(D.merah[d])}<span>Masuk atau libur?</span></div><div>${btnK("Masuk", "tmok", d, "kc")}${btn("Libur", "hk", d + ".libur", "kc", !!S.sibuk)}</div></div>`; }
const judul = () => `<div class="jd-jdl"><h1>Jadwal produksi</h1>${L() ? `<div>${pitaTM()}${pita()}</div>` : ""}</div>${L() ? "" : pitaTM() + pita()}`;
const navW = () => `<div class="jd-nv"><button type="button" aria-label="Seminggu sebelumnya" data-jd="geser" data-v="-7">${ik("kiri")}</button><b>${tg(S.w0)} – ${tg(S.w0 + nMg() * 7 - 1)}</b><button type="button" aria-label="Seminggu berikutnya" data-jd="geser" data-v="7">${ik("kanan")}</button>${S.w0 !== sen(HI) - 7 ? '<button type="button" class="jd-tt" data-jd="ini">Hari ini</button>' : ""}</div>`;

/* ---------- Order: satu baris per order ---------- */
const krmTeks = o => tkrm(o) ? "belum ada tanggal kirim" : `${bendera}${tg(o.k)}<i>${o.x ? "" : ", " + jarak(lagi(o.k))}</i>`;
function barisO(o, n, px) {
  const k = ked(o), w = WR[k.j], lw = o.k < HI && !o.x ? "jd-red" : "", g = garis(barOrder(o), S.w0, n, px, bend(o), { tl: L() ? 20 : 18 });
  if (L()) return `<button type="button" class="jd-ol" data-jd="buka" data-v="${e(o.id)}"><span class="jd-a1"><b>${e(o.n)}</b><small>${rb(o.q)} pcs</small><small class="jd-tp">${e(o.c)}</small></span>${g}<span class="jd-a2"><b class="${lw}">${krmTeks(o)}</b><small class="${w}">${k.t}</small></span></button>`;
  return `<button type="button" class="jd-ob" data-jd="buka" data-v="${e(o.id)}"><span class="jd-a1"><b>${e(o.n)}<i>${rb(o.q)} pcs</i></b><em class="${lw}">${krmTeks(o)}</em></span><span class="jd-a3"><span class="${w}">${k.t}</span></span>${g}</button>`;
}
function vOrder() {
  const n = nMg() * 7, px = pxHari(), a = D.order.filter(cocok).map(o => [o, ked(o).j]), G = [["Perlu dilihat", ["telat", "awas"]], ["Sesuai jadwal", ["aman"]], ["Rencana", ["rencana"]]].concat(S.semua ? [["Sudah dikirim", ["selesai"]]] : []);
  const isi = G.map(([j, k]) => [j, k.flatMap(z => a.filter(x => x[1] === z).map(x => x[0]).sort((p, q) => p.k - q.k))]).filter(x => x[1].length).map(([j, b]) => `<div class="jd-gj"><b>${j}</b><span>${b.length} order</span></div>${b.map(o => barisO(o, n, px)).join("")}`).join("");
  if (isi) return `<div class="jd-skr">${L() ? `<div class="jd-ol jd-kp"><span class="jd-a1">Order</span>${sumbu(S.w0, n, 1)}<span class="jd-a2">Tanggal kirim</span></div>` : sumbu(S.w0, n)}</div>${isi}${kunci(1)}`;
  return S.cari || S.klien ? `<div class="jd-ksg"><b>Tidak ada yang cocok</b>Coba kata lain, atau buka Saring.</div>` : `<div class="jd-ksg"><b>Belum ada order yang dijadwalkan</b>${D.belum.length ? "Mulai dari daftar order yang belum dijadwalkan di atas." : "Order baru muncul di sini begitu disetujui."}</div>`;
}

/* ---------- Bagian: satu baris per line dan bagian ---------- */
const BAG = () => [...["pola", "sampel", "bahan", "cut", "int"].map(t => [t, T[t][0]]), ...D.line.map(l => [l.id, l.n]), ["fin", "Finishing"]];
const siapa = i => BAG().map(g => g[0]).filter(b => kerja(i, b));
/** pekerjaan satu line atau bagian; diingat selama satu kali gambar (kalender sebulan memanggilnya ratusan kali) */
function isiBag(b) {
  if (!ingatBag.has(b)) ingatBag.set(b, D.order.filter(o => cocok(o) && (S.semua || !o.x)).flatMap(o => { const u = ujung(o.a); return o.a.filter(x => line(b) ? x.l === b : x.t === b && !x.l).map(x => ({ ...x, o, v: o.id, r: o.r, e: u(x), lb: namaP(o.n) })); })
    .concat(D.jalan.filter(x => cocok(x.o) && bg(x) === b).map(x => ({ ...x, r: 0, e: 0, lb: namaP(x.o.n) }))));
  return ingatBag.get(b);
}
function vBagian(w0, n, px, ringkas) {
  const ak = w0 + n - 1, sepi = [];
  const isi = BAG().map(([b, nm]) => {
    const l = line(b), a = isiBag(b), tampak = a.some(x => Math.max(x.s, x.e) >= w0 && x.m <= ak); if (!tampak && !(l && l.aktif && l.kap && !l.smp)) { if (l && l.aktif) sepi.push(nm); return ""; }
    const g = garis(a, w0, n, px, [], { tl: L() ? 22 : 26, b }), kap = l ? l.kap * 6 : 0;
    const bb = kap && !ringkas ? `<div class="jd-bb" style="--mg:${n / 7}">${[...Array(n / 7)].map((_, i) => { const v = beban(b, w0 + i * 7), mw = muatW(b, w0 + i * 7), lb = v > mw * LONGGAR; return `<span class="${lb ? "jd-lb" : ""}" style="--p:${mw ? Math.min(100, Math.round(v / mw * 100)) : 0}%"><i></i><b>${v ? rb(v) : "0"}</b>${lb ? `<small>lebih ${rb(v - mw)}</small>` : ""}</span>`; }).join("")}</div>` : "";
    const jm = new Set(a.filter(x => !x.sd).map(x => x.v)).size, kt = l ? teksKosong(b) : jm ? jm + " order" : "selesai semua", mu = kap ? `muat ${rb(kap)} pcs seminggu` : l ? "kapasitas belum diisi" : "";
    if (L()) return `<div class="jd-ol jd-bg${ringkas ? " jd-rk" : ""}"><span class="jd-a1"><b>${e(nm)}</b><small>${kt}</small>${mu && !ringkas ? `<small>${mu}</small>` : ""}</span><div>${g}${bb}</div></div>`;
    return `<div class="jd-ob jd-bg"><span class="jd-a1"><b>${e(nm)}</b><em>${kt}</em></span>${g}${bb}${mu ? `<span class="jd-a3"><span>${kap ? "pcs per minggu, muat " + rb(kap) : mu}</span></span>` : ""}</div>`;
  }).join("");
  return isi + (sepi.length && !ringkas ? `<p class="jd-ktr jd-sepi">Tanpa pekerjaan dan tanpa kapasitas: ${e(sepi.join(", "))}.</p>` : "");
}
const kartuBagian = () => { const n = nMg() * 7; return `<div class="jd-skr">${L() ? `<div class="jd-ol jd-bg jd-kp"><span class="jd-a1">Bagian</span>${sumbu(S.w0, n, 1)}</div>` : sumbu(S.w0, n)}</div>${vBagian(S.w0, n, L() ? (lebarGw() + 236) / n : pxHari())}${kunci()}`; };

/* ---------- Hari ini: daftar kerja satu hari ---------- */
const diHari = (x, h) => kerja(h, bg(x)) && (x.tj ? h === HI ? !x.sd : x.hr.has(h) : h === HI ? !x.sd && (x.m <= HI || !!x.lap) : h < HI ? (x.lap ? x.lap[0] <= h && x.lap[1] >= h : x.sd && x.m <= h && h <= x.s) : !x.sd && x.m <= h && h <= x.s);
/** beberapa baris jadwal tahap yang sama dari order yang sama, semuanya mundur = satu pekerjaan di daftar (yang paling lama mundur), bukan lima baris kembar */
const satukan = a => { const l = {}; return a.slice().sort((p, q) => mundur(q) - mundur(p)).filter(x => { const k = x.v + "|" + x.t + "|" + x.sub; x.jml = 1; if (!mundur(x)) return true; if (l[k]) { l[k].jml++; return false; } l[k] = x; return true; }); };
const kerjaHari = (h, bag) => BAG().map(([b, nm]) => { const a = isiBag(b).filter(x => diHari(x, h)); return [b, nm, h === HI ? satukan(a) : a]; }).filter(g => g[2].length && (!bag || bag === g[0]));
const jmHari = d => kerjaHari(d, "").reduce((s, x) => s + x[2].length, 0);
/** kiriman satu hari: tanggal kirim ordernya, dan kiriman sebagian yang dijadwalkan */
const kirimHari = h => D.order.concat(D.belum).filter(o => cocok(o) && !o.r).flatMap(o => (o.k === h ? [{ o }] : []).concat(o.kr.filter(x => x.m <= h && h <= x.s).map(x => ({ o, kr: x }))));
function barisK(x) {
  if (x.tj) return `<button type="button" class="jd-r" data-jd="${bukaX(x)}" data-v="${e(x.v)}"><span class="jd-n">${e(x.o.n)}<i>${rb(x.o.q)} pcs</i></span><span class="jd-p jd-kun">${x.o.a.length ? "di luar jadwal" : "tanpa jadwal"}</span>${ik("kanan")}<span class="jd-k">${S.h === HI && x.s < HI ? `Laporan terakhir ${hrTg(x.s)}` : "Ada laporan harian"}</span><span class="jd-s"></span></button>`;
  const m = S.h === HI ? mundur(x) : 0, n = lamaX(x), ke = hk(x.m, Math.min(S.h, x.s), bg(x)) || 1, w = WR[ked(x.o).j], dm = S.h === HI ? diamX(x) : 0;
  const ki = m ? x.lap ? `Seharusnya selesai ${tg(x.s)}` : `Belum mulai, seharusnya ${tg(x.m)}` : dm >= DIAM ? `Tanpa laporan sejak ${tg(x.lap[1])}` : S.h === x.s ? "Hari terakhir" : `Sampai ${hr(x.s)} ${tg(x.s)}`;
  return `<button type="button" class="jd-r" data-jd="buka" data-v="${e(x.v)}"><span class="jd-n">${e(x.o.n)}<i>${rb(x.q || x.o.q)} pcs</i></span><span class="jd-p">${m ? `<span class="${w}">mundur ${m} hari</span>` : `<small>hari ke-</small>${ke} <small>dari ${n}</small>`}</span>${ik("kanan")}<span class="jd-k">${ki}</span><span class="jd-s">${m && x.jml > 1 ? x.jml + " jadwal" : x.o.r ? "rencana" : e(x.sub)}</span></button>`;
}
/** keterangan satu hari di daftar kerja; kosong untuk hari kerja biasa */
function ketHari(d) {
  const k = D.kal[d], tm = D.merah[d], s = siapa(d); if ((!k && !tm && !mgg(d)) || !s.length) return "";
  const t = kerja(d, "") ? `${tm ? tm + ", " : ""}${k ? "semua masuk" : "sementara dihitung masuk"}` : `Yang masuk: ${s.map(namaB).join(", ")}${!k ? ", menurut laporan harian" : ""}`;
  return `<div class="jd-hkk"><span>${e(besar(t))}</span>${tulis() ? btn("Ubah", "hk", d + ".", "kc") : ""}</div>`;
}
function barisKirim({ o, kr: x }) {
  const kn = o.x ? "terkirim" : x ? "kirim " + (x.sub === "Akhir" ? "akhir" : "sebagian") : jarak(lagi(o.k));
  return `<button type="button" class="jd-r" data-jd="${o.a.length ? "buka" : "belum"}" data-v="${e(o.id)}"><span class="jd-n">${e(o.n)}<i>${rb(x && x.q ? x.q : o.q)} pcs</i></span><span class="jd-p ${!x && o.k < HI && !o.x ? "jd-red" : ""}">${kn}</span>${ik("kanan")}<span class="jd-k">${e(o.c)}</span><span class="jd-s">${o.a.length ? hrTg(x ? x.m : o.k) : "belum dijadwalkan"}</span></button>`;
}
function vHari() {
  const g = kerjaHari(S.h, S.bag), n = g.reduce((s, x) => s + x[2].length, 0), w = sen(S.h), ini = S.h === HI, tl = ini ? g.flatMap(x => x[2]).filter(mundur).length : 0, tj = g.flatMap(x => x[2]).filter(x => x.tj).length;
  const kh = S.bag ? [] : ini ? D.order.concat(D.belum).filter(o => cocok(o) && !o.x && !o.r && o.k < w + 6).map(o => ({ o })).concat(kirimHari(S.h).filter(x => x.kr)).sort((a, b) => a.o.k - b.o.k) : kirimHari(S.h);
  const strip = `<div class="jd-hh"><button type="button" aria-label="Minggu sebelumnya" data-jd="hgeser" data-v="-7">${ik("kiri")}</button>${HR.map((h, i) => { const d = w + i, k = kirimHari(d).length; return `<button type="button" class="${d === HI ? "jd-ini" : ""}${siapa(d).length ? "" : " jd-lb"}" aria-pressed="${d === S.h}" data-jd="hari" data-v="${d}" aria-label="${HP[i]} ${tg(d)}, ${jmHari(d)} pekerjaan${k ? ", ada kiriman" : ""}"><small>${h}</small><b>${dt(d).getUTCDate()}</b>${k ? bendera : "<s></s>"}</button>`; }).join("")}<button type="button" aria-label="Minggu berikutnya" data-jd="hgeser" data-v="7">${ik("kanan")}</button></div>`;
  const kp = `<div class="jd-kh"><div><h2>${HP[mod(S.h, 7)]}, ${dt(S.h).getUTCDate()} ${BP[dt(S.h).getUTCMonth()]}</h2><p>${n} pekerjaan${tl ? `, ${tl} mundur` : ""}${tj ? `, ${tj} tanpa jadwal` : ""}${ini ? "" : ` <button type="button" class="jd-tt" data-jd="hari" data-v="${HI}">Kembali ke hari ini</button>`}</p></div><button type="button" class="jd-btn jd-kc" data-jd="kal">${ik("kal", 16)}Kalender</button><button type="button" class="jd-btn jd-kc" data-jd="pbag">${S.bag ? e(namaB(S.bag)) : "Semua bagian"}${ik("bawah", 15)}</button></div>${ketHari(S.h)}`;
  const dft = g.map(([, nm, a]) => `<div class="jd-gr"><div class="jd-g"><b>${e(nm)}</b></div>${a.slice().sort((p, q) => mundur(q) - mundur(p) || (p.tj || 0) - (q.tj || 0) || p.o.k - q.o.k).map(barisK).join("")}</div>`).join("");
  const kr = kh.length ? `<div class="jd-gr"><div class="jd-g"><b>${ini ? "Kirim sampai Sabtu ini" : S.h < HI ? "Tanggal kirim" : "Kirim"}</b></div>${kh.map(barisKirim).join("")}</div>` : "";
  const lbr = siapa(S.h).length ? "" : `<div class="jd-ksg jd-lbh"><b>Libur${D.merah[S.h] ? ", " + e(D.merah[S.h]) : ""}</b>Masuk lagi ${hrTg(geser(S.h, 1, ""))}.${tulis() ? btn("Ada yang masuk", "hk", S.h + ".sebagian") : ""}</div>`;
  const kosong = `<div class="jd-ksg"><b>Tidak ada pekerjaan terjadwal</b>${D.order.length ? "Pilih hari atau bagian lain." : "Mulai dari daftar order yang belum dijadwalkan."}</div>`;
  const kiri = `<div class="jd-kartu">${strip}${kp}${lbr ? kr + lbr : dft || kr ? kr + dft : kosong}</div>`;
  if (!L()) return kiri;
  const lw = (lebarApp() - 16) * 7 / 12 - 164;
  return `<div class="jd-dk jd-hr2">${kiri}<div class="jd-kartu jd-mgk"><div class="jd-kj"><h2>Seminggu per bagian</h2><span>${tg(w)} – ${tg(w + 6)}</span></div><div class="jd-ol jd-rk jd-kp"><span class="jd-a1"></span><div class="jd-sh">${HR.map((h, i) => `<span class="${w + i === HI ? "jd-x" : siapa(w + i).length ? "" : "jd-lb"}">${h} ${dt(w + i).getUTCDate()}</span>`).join("")}</div></div>${vBagian(w, 7, lw / 7, 1)}${kunci()}</div></div>`;
}

/* ---------- kartu melayang ---------- */
const md = (j, sub, isi, { kaki = "", k = "", atas = "", kn = "", jm = "" } = {}) => `<div class="jd-ov" data-jd="luar"><div class="jd-md ${k.split(" ").filter(Boolean).map(x => "jd-" + x).join(" ")}" role="dialog" aria-modal="true" aria-label="${e(j)}"><header><div><h2>${e(j)}${jm ? `<i>${jm}</i>` : ""}</h2><p>${sub}</p></div><div class="jd-kn">${kn}<button type="button" class="jd-ttp" aria-label="Tutup" data-jd="tutup">${ik("tutup")}</button></div></header>${atas}<div class="jd-bd">${isi}</div>${kaki}</div></div>`;
const lebarMd = k => Math.min(innerWidth - 24, L() ? k : 480);
function miniGaris(a, kr, lb) {
  if (!a.length) return ""; const w0 = sen(Math.min(HI, ...a.map(x => x.m), ...kr.map(k => k.i))), n = sen(Math.max(...kr.map(k => k.i), ...a.map(x => Math.max(x.s, x.e || 0)))) - w0 + 7, sl = Math.ceil(n / 7 / (lb / 52));
  return `<div class="jd-mini"><div class="jd-sb" style="--mg:${n / 7}">${[...Array(n / 7)].map((_, i) => `<span class="${HI >= w0 + i * 7 && HI < w0 + i * 7 + 7 ? "jd-ini" : ""}">${i % sl ? "" : tg(w0 + i * 7)}</span>`).join("")}</div>${garis(a, w0, n, lb / n, kr)}</div>`;
}
/** "Perjalanan order" di halaman Produksi, lewat pembuka milik kotak Cari; null = akun ini tidak boleh ke sana (tombolnya tidak ditawarkan) */
const tujuanOrder = o => { try { return o.r || !rjdCariTempatBoleh_("po").some(t => t.id === "jalan") ? null : rjdCariDataTujuan_({ d: "po", x: "jalan", n: o.po }); } catch (x) { return null; } };
function stTahap(x, warna) {
  const m = mundur(x), dm = diamX(x);
  if (x.sd) return ["", !x.p ? "Rencananya sudah lewat" : x.lap ? `Selesai, laporan terakhir ${tg(x.lap[1])}` : "Dianggap selesai, tahap berikutnya sudah jalan"];
  if (m) return [warna, `${x.lap ? "Belum selesai" : "Belum mulai"}, mundur ${m} hari`];
  if (dm >= DIAM) return ["jd-kun", `Tanpa laporan ${dm} hari`];
  return ["", x.m <= HI ? `Hari ke-${hk(x.m, Math.min(HI, x.s), bg(x)) || 1} dari ${lamaX(x)}` : x.lap ? "Sudah mulai lebih awal" : `Mulai ${jarak(lagi(x.m))}`];
}
function mRinci(o) {
  const k = ked(o), bisa = k.g && o.k >= HI && tulis(), dua = o.a.filter(z => z.l).length > 1, rg = x => x.m === x.s ? tg(x.m) : `${tg(x.m)} – ${tg(x.s)}`;
  const bs = o.a.map(x => {
    const [w, t] = stTahap(x, WR[k.j]), ct = [x.lx ? `Laporannya dari ${x.lx}` : "", x.ket].filter(Boolean).join(". ");
    return `<div class="jd-th"><i class="jd-t-${x.t}"></i><b>${T[x.t][0]}${x.sub ? " " + e(x.sub) : ""}${x.t === "sew" ? ` ${e(lp(x.l))}${dua ? ` <span>${rb(x.q)} pcs</span>` : ""}` : ""}</b><span class="jd-num">${rg(x)}</span><small class="${w}">${t}</small><small class="jd-num">${x.lap && !x.sd ? `laporan ${tg(x.lap[1])}` : `${lamaX(x)} hari`}</small>${ct ? `<small class="jd-ctt">${e(ct)}</small>` : ""}</div>`;
  }).join("");
  const sb = o.kr.map(x => `<div class="jd-th"><i class="jd-fl jd-sbg">${bendera}</i><b>Kirim ${x.sub === "Akhir" ? "akhir" : "sebagian"}${x.q ? ` <span>${rb(x.q)} pcs</span>` : ""}</b><span class="jd-num">${rg(x)}</span><small>${besar(jarak(lagi(x.m)))}</small>${x.ket ? `<small class="jd-ctt">${e(x.ket)}</small>` : ""}</div>`).join("");
  const kr = `<div class="jd-th"><i class="jd-fl ${k.j === "telat" ? "jd-red" : ""}">${bendera}</i><b>Kirim</b><span class="jd-num">${tkrm(o) ? "" : tg(o.k)}</span><small class="${o.k < HI && !o.x ? "jd-red" : ""}">${o.x ? "Sudah dikirim" : tkrm(o) ? "Tanggal kirimnya belum diisi di order" : besar(jarak(lagi(o.k)))}</small></div>`;
  const st = k.j === "telat" || k.j === "awas" ? `<div class="jd-sts jd-${k.j}"><b>${k.t}</b>${bisa ? btnK(`Geser sisa jadwal ${k.g} hari`, "sisa", o.id, "kc") : k.g && o.k < HI ? `<span>Tanggal kirimnya sudah lewat ${-lagi(o.k)} hari.</span>` : ""}</div>` : k.j === "rencana" ? `<div class="jd-sts jd-rcn"><b>${k.t}</b><span>Jadwalnya ikut pindah ke PO saat disetujui.</span></div>` : "";
  const kk = (tujuanOrder(o) ? btn("Buka order", "order", o.id) : "") + (o.x || !tulis() ? "" : btn("Ubah jadwal", "ubah", o.id, "ut", !!S.sibuk));
  return md(o.n, `${o.r ? "Pengajuan " : "PO "}${e(o.po)}, ${e(o.c)}`, st + `<div class="jd-ths">${bs}${sb}${kr}</div>`, { k: "rnc", jm: rb(o.q) + " pcs", atas: miniGaris(barOrder(o), bend(o), lebarMd(560) - 2), kaki: kk ? `<div class="jd-kaki2">${kk}</div>` : "" });
}
function mBelum() {
  const a = blm(), b = a.filter(x => !x.f), c = a.filter(x => x.f === 1), r = a.filter(x => x.f === 2);
  const baris = x => { const { o, m, t } = x, jl = o.jl ? `${T[o.jl.t][0]} sudah jalan sejak ${tg(o.jl.lap[0])}` : ""; return `<div class="jd-bl"><div><b>${e(o.n)}</b> <span>${rb(o.q)} pcs</span><small class="jd-tp">${tkrm(o) ? "" : `Kirim ${tg(o.k)}, `}${e(o.c)}</small>${jl ? `<small class="jd-tp">${jl}</small>` : ""}${x.f === 1 ? (jl ? "" : `<small class="jd-tp">${e(o.th)}</small>`) : `<small class="${m === TK ? "" : m <= HI ? "jd-red" : m <= HI + 6 ? "jd-kun" : "jd-tb"}">${besar(t ? t + " " + batas(m) : blmTeks(x))}</small>`}</div>${tulis() ? btn("Jadwalkan", "jadwal", o.id, x.f ? "" : "ut") : ""}</div>`; }, grup = (t, z) => z.length ? `<div class="jd-gj"><b>${t}</b><span>${z.length} order</span></div>${z.map(baris).join("")}` : "";
  const isi = b.map(baris).join("") + grup("Sudah Finishing atau packing", c) + grup("Pengajuan belum disetujui", r);
  return md("Belum dijadwalkan", b.length ? `${b.length} order, yang paling mendesak di atas` : r.length ? "Tinggal pengajuan yang belum disetujui" : a.length ? "Tinggal yang sudah di ujung produksi" : S.cari || S.klien ? "Tidak ada yang cocok dengan saringan" : "Semua order sudah dijadwalkan", isi || '<div class="jd-ksg"><b>Tidak ada yang menunggu</b>Order baru muncul di sini begitu disetujui.</div>', { k: "rt", kaki: tulis() ? `<div class="jd-kaki2">${btn("Tambah rencana order", "rencana")}</div>` : "" });
}
const pilihan = (a, kini, aksi) => `<div class="jd-plh">${a.map(([v, t]) => `<button type="button" aria-pressed="${kini === v}" data-jd="${aksi}" data-v="${e(v)}"><span>${e(t)}</span>${kini === v ? ik("centang", 16) : ""}</button>`).join("")}</div>`;
const mSaring = () => md("Saring", "Berlaku di semua tampilan", `<p class="jd-lbl">Klien</p>${pilihan([["", "Semua klien"], ...[...new Set([...D.order, ...D.belum].map(o => o.c))].sort((a, b) => a.localeCompare(b)).map(c => [c, c])], S.klien, "klien")}<label class="jd-ck"><input type="checkbox" data-c="semua"${S.semua ? " checked" : ""}><span>Tampilkan order yang sudah dikirim</span></label>`);
const mBag = () => md("Pilih bagian", "Daftar kerja hanya menampilkan bagian ini", pilihan([["", "Semua bagian"], ...BAG().filter(([b]) => isiBag(b).length || ((line(b) || {}).aktif && line(b).kap))], S.bag, "bag"));
function mKal() {
  const m0 = mod(new Date(Date.UTC(S.th, S.bl, 1)).getUTCDay() - 1, 7), jm = new Date(Date.UTC(S.th, S.bl + 1, 0)).getUTCDate(), sel = [...Array(m0)].map(() => "<span></span>"), adaTM = Object.keys(D.merah).some(i => dt(+i).getUTCFullYear() === S.th);
  for (let d = 1; d <= jm; d++) { const i = ix(isoI(Math.round((Date.UTC(S.th, S.bl, d) - E0) / 864e5))), n = jmHari(i), k = kirimHari(i), lb = !siapa(i).length, tm = D.merah[i]; sel.push(`<button type="button" class="${i === HI ? "jd-ini" : ""}${lb ? " jd-lb" : ""}${tm ? " jd-tm" : ""}" aria-pressed="${!S.atur && i === S.h}" data-jd="kalhari" data-v="${i}" aria-label="${tg(i)}${tm ? ", " + e(tm) : ""}, ${lb ? "libur" : n + " pekerjaan"}${k.length ? ", kirim " + e(k.map(z => z.o.n).join(", ")) : ""}"><b>${d}</b>${n ? `<small>${n}${L() ? " kerja" : ""}</small>` : lb && !mgg(i) ? "<small>libur</small>" : ""}${k.length ? `<em class="${k.some(z => !z.o.x && z.o.a.length && ked(z.o).j === "telat") ? "jd-red" : ""}">${bendera}${L() ? `<i>${e(k[0].o.n)}</i>` : ""}</em>` : ""}</button>`); }
  return md(`${BP[S.bl]} ${S.th}`, S.atur ? "Ketuk tanggal yang mau diliburkan atau dimasukkan." : "Angka: pekerjaan hari itu. Bendera: tanggal kirim.", `<div class="jd-kl">${HR.map(h => `<i>${h}</i>`).join("")}${sel.join("")}</div>${adaTM ? "" : `<p class="jd-ktr jd-ktk">Daftar tanggal merah ${S.th} belum ada, jadi belum ditandai di sini.</p>`}`, { k: "kld", kaki: tulis() ? `<div class="jd-kaki2">${btn(S.atur ? "Kembali ke kalender kerja" : "Atur hari libur dan lembur", "atur")}</div>` : "", kn: [["-1", "kiri", "Bulan sebelumnya"], ["1", "kanan", "Bulan berikutnya"]].map(([v, i, t]) => `<button type="button" aria-label="${t}" data-jd="bln" data-v="${v}">${ik(i)}</button>`).join("") });
}

/* ---------- satu tanggal dinyatakan semua masuk, sebagian, atau libur ---------- */
const kalBaru = h => { const k = { ...D.kal }; for (let i = h.d; i < h.d + (h.j === "libur" ? h.n : 1); i++) k[i] = { j: h.j, b: h.j === "sebagian" ? h.b : [] }; return k; };
/**
 * Jadwal sesudah tanggal itu berubah. Lama tiap pekerjaan tetap. Masuk di hari libur: yang sedang jalan selesai lebih cepat, yang belum mulai tidak ikut
 * maju. Libur: yang jalan mundur, dan tahap atau antrean line di belakangnya ikut hanya kalau memang tersusul. Pekerjaan yang hitungan hari kerjanya tidak
 * berubah tidak disentuh sama sekali, jadi tanggal yang sudah diatur orang tidak ikut "dirapikan".
 */
function hitungHK(h) {
  const kl = D.kal, O = D.order.filter(o => !o.x).map(o => ({ ...o, a: o.a.map(x => ({ ...x })) })), k0 = Object.fromEntries(O.map(o => [o.id, ked(o).j]));
  const A = O.flatMap(o => o.a.map(x => ({ x, o, b: bg(x), u: UR.indexOf(x.t), m0: x.m, s0: x.s, lm: lamaX(x), h0: hk(x.m, x.s, bg(x)) }))).filter(z => !z.x.sd && !z.x.ti);
  const jr = A.map(z => A.map(y => selisih(y.s0, z.m0, z.b) > 0 ? ["m", 1] : ["s", Math.min(1, selisih(y.s0, z.s0, z.b))]));   // yang berurutan tetap berurutan; yang memang tumpang tindih hanya dijaga tidak selesai lebih dulu
  D.kal = kalBaru(h);
  try {
    if (h.d >= HI) {
      const taruh = (z, m) => { if (!z.x.lap) z.x.m = masuk(m, z.b); z.x.s = sampai(z.x.m, z.lm, z.b); }; A.forEach(z => { if (hk(z.m0, z.s0, z.b) !== z.h0) taruh(z, z.m0); });
      for (let p = 0, gerak = true; gerak && p < 99; p++) { gerak = false; A.forEach((z, i) => { if (z.x.lap || z.m0 < h.d) return; let m = z.x.m; A.forEach((y, j) => { if (y.x.s > y.s0 && ((y.o === z.o && y.u < z.u) || (y.x.l && y.x.l === z.x.l && y.s0 < z.m0))) { const [u, c] = jr[i][j], mau = geser(y.x.s, c, z.b); m = Math.max(m, u === "m" ? mau : z.x.s < mau ? geser(z.x.m, selisih(z.x.s, mau, z.b), z.b) : m); } }); if (m > z.x.m) { taruh(z, m); gerak = true; } }); }
    }
    const brb = A.filter(z => z.x.s !== z.s0 || z.x.m !== z.m0);
    const ub = O.map(o => { const a = brb.filter(z => z.o === o).sort((p, q) => q.u - p.u || q.x.s - p.x.s), k = ked(o); return a.length && { o, z: a[0], k, baru: k.j === "telat" && k0[o.id] !== "telat" }; }).filter(Boolean).sort((p, q) => q.baru - p.baru || p.o.k - q.o.k);
    return { ub, brb };
  } finally { D.kal = kl; }
}
const jalanDi = (b, d) => D.order.filter(o => !o.r && !o.x && o.a.some(x => bg(x) === b && !x.sd && x.m <= d && (x.s >= d || mundur(x)))).length;
function mHK() {
  const h = S.hk, d = h.d, tm = D.merah[d], lap = D.lapor[d] || [], { ub } = hitungHK(h), ak = d + h.n - 1, biasa = !D.kal[d];
  const cp = h.j !== "sebagian" ? "" : `<div class="jd-cps">${BAG().map(([b, nm]) => [b, nm, jalanDi(b, d)]).filter(([b, , n]) => n || ((line(b) || {}).aktif && line(b).kap) || lap.includes(b) || h.b.includes(b)).map(([b, nm, n]) => `<button type="button" aria-pressed="${lap.includes(b) || h.b.includes(b)}" data-jd="hkb" data-v="${e(b)}"${lap.includes(b) ? " disabled" : ""}>${e(nm)}<small>${lap.includes(b) ? "ada laporan" : n ? n + " order" : tanpaJdw(b) ? tanpaJdw(b) + " tanpa jadwal" : "kosong"}</small></button>`).join("")}</div>`;
  const lm = h.j !== "libur" ? "" : `<div class="jd-lk jd-lbr"><button type="button" aria-label="Libur dipendekkan sehari" data-jd="hkn" data-v="-1"${h.n < 2 ? " disabled" : ""}>${ik("kurang", 16)}</button><label><small>libur</small>${h.n} hari${h.n > 1 ? `, sampai ${hrTg(ak)}` : ""}</label><button type="button" aria-label="Libur diperpanjang sehari" data-jd="hkn" data-v="1">${ik("tambah", 16)}</button></div>`;
  const ds = ub.length ? `<div class="jd-hus"><p class="jd-lbl">${ub.length} order berubah</p>${ub.slice(0, 5).map(({ o, z, k, baru: br }) => `<div class="jd-hu"><b>${e(o.n)}</b><b>${tg(z.x.s)}</b><small class="${br ? "jd-red" : ""}">${br ? k.t : `${T[z.x.t][0]}${z.x.l ? " " + e(lp(z.x.l)) : ""} selesai`}</small><small>${z.x.s === z.s0 ? `mulai ${tg(z.x.m)}` : `tadinya ${tg(z.s0)}`}</small></div>`).join("")}${ub.length > 5 ? `<p class="jd-ktr">dan ${ub.length - 5} order lain</p>` : ""}</div>` : '<p class="jd-ktr">Tidak ada jadwal yang berubah.</p>';
  const ct = d < HI ? "Hari yang sudah lewat tidak menggeser jadwal, hanya hitungan mundurnya." : !ub.length ? "" : h.j === "libur" || ub.some(x => x.z.x.s > x.z.s0) ? "Tahap berikutnya ikut mundur hanya kalau tersusul." : "Yang belum mulai tidak ikut maju.";
  return md(`${HP[mod(d, 7)]}, ${dt(d).getUTCDate()} ${BP[dt(d).getUTCMonth()]}`, tm ? `Tanggal merah, ${e(tm)}` : mgg(d) ? "Biasanya libur" : "Hari kerja biasa", `<div class="jd-seg">${[["semua", "Semua masuk"], ["sebagian", "Sebagian"], ["libur", "Libur"]].map(([v, t]) => `<button type="button" aria-pressed="${h.j === v}" data-jd="hkj" data-v="${v}">${t}</button>`).join("")}</div>${cp}${lm}${ds}${ct ? `<p class="jd-ktr">${ct}</p>` : ""}`, { k: "frm hkm", kaki: `${h.psn ? `<p class="jd-psn" role="alert">${e(h.psn)}</p>` : ""}<div class="jd-tot">${biasa ? "" : btnK("Seperti biasa", "hkw")}${btnK("Simpan", "hks", "", "ut")}</div>` });
}

/* ---------- menjadwalkan: semua tahap satu order dalam satu kartu ---------- */
const bagiNaik = (q, p) => Math.max(1, Math.ceil((q || 0) / Math.max(1, p)));
const lamaBawaan = (t, q, l) => t === "sew" ? bagiNaik(q, (line(l) || {}).kap || D.lama.sewingTanpaKapasitas) : t === "cut" ? bagiNaik(q, D.lama.cuttingPerHari) : t === "fin" ? Math.max(D.lama.finishingMin, bagiNaik(q, D.lama.finishingPerHari)) : t === "int" ? D.lama.interlining : D.lama[t] || 2;
function susun(f) {
  const G = UR.map(t => f.a.filter(x => x.t === t)).filter(g => g.length);
  if (f.mode === "mundur") { let z = f.k - 1; G.slice().reverse().forEach(g => { g.forEach(x => { if (x.lap) return; const b = bg(x); x.s = masuk(z, b, -1); x.m = geser(x.s, 1 - x.lm, b); }); z = Math.min(...g.map(x => x.m)) - 1; }); }
  if (f.mode === "maju") { let m = HI + 1; G.forEach(g => { g.forEach(x => { if (x.lap) return; const b = bg(x); x.m = masuk(x.t === "sew" ? Math.max(m, kosongMulai(x.l, f.id)) : m, b); x.s = sampai(x.m, x.lm, b); }); m = Math.max(...g.map(x => x.s)) + 1; }); }
  return f;
}
function lebihF(f, id) { const a = f.a.filter(x => x.l === id && !x.sd), r = []; if (!a.length || !(line(id) || {}).kap) return r; const s = Math.max(...a.map(x => x.s)); for (let w = Math.max(sen(HI), sen(Math.min(...a.map(x => x.m)))); w <= s; w += 7) { const b = beban(id, w, f.id, a), kap = muatW(id, w); if (b > kap * LONGGAR) r.push([w, b, kap]); } return r; }
/** rencana baru untuk satu order di satu line. Yang sudah jalan menurut laporan harian tidak dijadwalkan ulang: tahap sebelumnya dilewati, tahap itu sendiri dipasang mulai laporan pertamanya. */
function buatF(o, l) {
  const j = o.jl, kini = j ? UR.indexOf(j.t) : o.f ? UR.indexOf("fin") : 0, masih = t => j && (t === j.t || (UR.indexOf(t) >= UR.indexOf(j.dr) && UR.indexOf(t) < kini && o.lt[t] && hk(o.lt[t][1] + 1, HI - 1, "") < DIAM));   // yang masih jalan bersamaan ikut dipasang
  const tt = UR.filter(t => masih(t) || (UR.indexOf(t) >= kini && ["pola", "cut", "sew", "fin"].includes(t)));
  const a = tt.map(t => { const ls = t === "sew" ? l : "", lm = lamaBawaan(t, o.q, l), x = { t, lm, l: ls, q: t === "sew" ? o.q : 0, sub: "", ket: "" }; if (masih(t)) { x.lap = o.lt[t]; x.m = x.lap[0]; x.s = Math.max(HI, sampai(x.m, lm, bg(x))); x.lm = lamaX(x); } return x; });
  return susun({ id: o.id, n: o.n, q: o.q, k: o.k, baru: 1, mode: tkrm(o) ? "maju" : "mundur", ikut: true, a, kr: o.kr.map(x => ({ ...x })), buang: [], asal: asalF(o) });
}
const asalF = o => Object.fromEntries(o.a.concat(o.kr).filter(x => x.id).map(x => [x.id, { m: x.m, s: x.s, l: x.l, q: x.q0, sub: x.sub, ket: x.ket }]));
/** line yang dipilihkan = yang paling longgar di minggu-minggu itu, lalu yang boleh mulai paling belakangan. Hasilnya diingat sampai datanya berubah. */
function baru(o) {
  if (ingat.has(o.id)) return ingat.get(o.id);
  const calon = o.jl && o.jl.l ? [line(o.jl.l)] : PIL(), f = (calon.length ? calon : [{ id: "" }]).map(l => { const g = buatF(o, l.id); return { f: g, n: lebihF(g, l.id).reduce((s, x) => s + x[1] - x[2], 0), m: Math.min(TK, ...g.a.filter(x => !x.lap).map(x => x.m)) }; }).sort((a, b) => a.n - b.n || b.m - a.m)[0].f;
  ingat.set(o.id, f); return f;
}
const salinF = f => ({ ...f, a: f.a.map(x => ({ ...x })), kr: f.kr.map(x => ({ ...x })), buang: f.buang.slice() });
function pindahLine(f) { const a = f.a.filter(x => x.t === "sew"); if (a.length !== 1 || a[0].lap) return ""; const c = PIL().filter(l => l.id !== a[0].l && l.kap).find(l => { const g = salinF(f); gantiLine(g, g.a.find(z => z.t === "sew"), l.id); return !lebihF(g, l.id).length && Math.max(...g.a.map(x => x.s)) <= f.k; }); return c ? c.id : ""; }
/** menyambung ulang tanggal sesudah lama atau line satu tahap berubah; tahap yang lamanya sudah cocok tidak disentuh */
function rapikan(f) {
  if (f.mode) return susun(f); let z = null;
  UR.forEach(t => { const g = f.a.filter(x => x.t === t); g.forEach(x => { if (x.sd || x.ti) return; const b = bg(x); if (t === "fin" && !x.lap && z !== null && x.m <= z) x.m = z; else if (x.id && lamaX(x) === x.lm) return; if (!x.lap) x.m = masuk(x.m, b); x.s = sampai(x.m, x.lm, b); }); if (t === "sew" && g.length) z = Math.min(...g.map(x => x.s)); }); return f;
}
function gantiLine(f, x, l) { x.l = l; x.lm = lamaBawaan("sew", x.q, l); rapikan(f); }
function geserF(i, dm, dl, ke) {
  const f = S.f, x = f.a[i], b = bg(x), lama = x.s, pindah = dm || ke !== undefined; if (x.lm + dl < 1) return;
  x.lm += dl; if (dl && f.mode && !x.lap) { susun(f); return; }
  if (pindah) { f.mode = ""; x.m = ke === undefined ? geser(x.m, dm, b) : masuk(ke, b); } x.s = sampai(x.m, x.lm, b); if (f.mode) { susun(f); return; } const g = selisih(lama, x.s, b);
  if (f.ikut) f.a.forEach(z => { if (z.sd || z.ti || UR.indexOf(z.t) <= UR.indexOf(x.t)) return; if (z.lap) z.lm = Math.max(1, z.lm + g); else z.m = geser(z.m, g, bg(z)); z.s = sampai(z.m, z.lm, bg(z)); });
}
const pilLine = (f, x, gnd) => { const a = D.line.filter(l => (l.aktif && !l.smp) || l.id === x.l).concat(D.line.filter(l => l.aktif && l.smp && l.id !== x.l)); return `${x.l ? "" : '<option value="">Pilih line</option>'}${a.map(l => `<option value="${e(l.id)}"${l.id === x.l ? " selected" : ""}>${e(gnd ? lp(l.id) : l.n)}, ${l.kap || l.smp ? teksKosong(l.id, f.id, gnd).replace("kosong sampai", "kosong s/d") : "tanpa kapasitas"}</option>`).join("")}`; };
function mForm() {
  const f = S.f, sw = f.a.filter(x => x.t === "sew"), aw = Math.min(TK, ...f.a.filter(x => !x.lap && !x.sd).map(x => x.m)), ak = Math.max(-TK, ...f.a.map(x => x.s)), tl = ak - f.k, wr = [], jln = f.baru && f.a.find(x => x.lap), belah = sw.length === 1 && !sw[0].sd && !sw[0].ti && f.q >= 100 && PIL().length > 1, subs = (JM_DATA.subTahap || {}).Sampel || ["Approval", "Photoshoot"];
  if (f.mode === "mundur" && aw <= HI) wr.push(["jd-red", `Dihitung mundur, ${jln ? "tahap berikutnya" : "order ini"} seharusnya mulai ${tg(aw)}.`, btn("Mulai besok saja", "mode", "maju", "kc")]);
  if (tl > 0) wr.push(["jd-red", `Selesai ${tg(ak)}, ${tl} hari sesudah tanggal kirim.`, belah ? btn("Bagi ke dua line", "bagi", "", "kc") : ""]);
  [...new Set(sw.map(x => x.l))].forEach(id => { const r = lebihF(f, id); if (r.length) { const p = pindahLine(f); wr.push(["jd-kun", `${e(ln(id))} penuh di minggu ${tg(r[0][0])}: ${rb(r[0][1])} pcs, muatnya ${rb(r[0][2])}.`, p ? btn(`Pindah ke ${e(ln(p))}`, "pindah", p, "kc") : ""]); } else if (id && line(id) && !line(id).kap && !line(id).smp && sw.some(x => x.l === id && !x.sd)) wr.push(["jd-kun", `Kapasitas ${e(ln(id))} belum diisi di master line, jadi lamanya perkiraan ${rb(D.lama.sewingTanpaKapasitas)} pcs sehari.`, ""]); });
  const baris = f.a.map((x, i) => {
    const nm = T[x.t][0], gnd = x.t === "sew" && sw.length > 1, jl = !!x.lap, nl = nm + (x.l && gnd ? " " + lp(x.l) : ""), lma = jl ? Math.max(1, hk(Math.min(x.m, x.lap[0]), x.s, bg(x))) : x.lm;
    if (x.sd || x.ti) return `<div class="jd-tf jd-sdh"><div class="jd-t1"><i class="jd-t-${x.t}"></i><b>${nm}${x.sub ? " " + e(x.sub) : ""}${x.l ? " " + e(lp(x.l)) : ""}</b><span>${x.ti ? "tanpa ID, ubah di sheet" : `selesai ${tg(x.lap ? x.lap[1] : x.s)}`}</span>${x.ti ? "" : btn("Ubah", "fbuka", i, "kc")}</div></div>`;
    const hp = f.a.length > 1 || !f.baru ? `<button type="button" class="jd-hps" aria-label="Hapus ${e(nl)}" data-jd="fhapus" data-v="${i}">${ik("tutup", 15)}</button>` : "";
    return `<div class="jd-tf"><div class="jd-t1"><i class="jd-t-${x.t}"></i><b>${nm}</b><span>sampai <b class="${jl && mundur(x) ? "jd-red" : ""}">${hr(x.s)}, ${tg(x.s)}</b></span>${hp}</div>
      ${x.t === "sew" ? `<div class="jd-t3${gnd ? " jd-dua" : ""}"><select data-i="l.${i}" aria-label="Line untuk Sewing">${pilLine(f, x, gnd)}</select>${gnd ? `<label class="jd-qp"><input data-i="q.${i}" inputmode="numeric" value="${x.q}" aria-label="Jumlah untuk ${e(ln(x.l))}"><span>pcs</span></label>` : ""}</div>` : ""}
      ${x.t === "sampel" ? `<div class="jd-t3"><select data-i="b.${i}" aria-label="Jenis sampel">${x.sub ? "" : '<option value="">Pilih jenis sampel</option>'}${subs.map(s => `<option${s === x.sub ? " selected" : ""}>${e(s)}</option>`).join("")}</select></div>` : ""}
      <div class="jd-t2"><div class="jd-lk"><button type="button" aria-label="${e(nl)} mulai sehari lebih awal" data-jd="fm" data-v="${i}.-1"${jl ? " disabled" : ""}>${ik("kiri", 16)}</button><label>${jl ? `<small>sudah mulai</small>${hr(x.lap[0])}, ${tg(x.lap[0])}` : `<small>mulai</small>${hr(x.m)}, ${tg(x.m)}<input type="date" data-i="m.${i}" value="${isoI(x.m)}" aria-label="${e(nl)} mulai tanggal">`}</label><button type="button" aria-label="${e(nl)} mulai sehari lebih lambat" data-jd="fm" data-v="${i}.1"${jl ? " disabled" : ""}>${ik("kanan", 16)}</button></div>
      <div class="jd-lk"><button type="button" aria-label="${e(nl)} dipendekkan sehari" data-jd="fl" data-v="${i}.-1"${x.lm < 2 ? " disabled" : ""}>${ik("kurang", 16)}</button><label><small>lama</small>${lma} hari</label><button type="button" aria-label="${e(nl)} diperpanjang sehari" data-jd="fl" data-v="${i}.1">${ik("tambah", 16)}</button></div></div>${f.cat || x.ket ? `<input class="jd-ctn" data-i="c.${i}" value="${e(x.ket)}" maxlength="200" placeholder="Catatan" aria-label="Catatan ${e(nl)}">` : ""}</div>`;
  }).join("");
  const kirim = f.kr.map((x, i) => x.ti ? "" : `<div class="jd-tf"><div class="jd-t1"><i class="jd-fl">${bendera}</i><b>Kirim sebagian</b><span></span><button type="button" class="jd-hps" aria-label="Hapus kiriman ${tg(x.m)}" data-jd="krhapus" data-v="${i}">${ik("tutup", 15)}</button></div><div class="jd-t3 jd-tiga"><div class="jd-lk jd-lk1"><label><small>tanggal</small>${hr(x.m)}, ${tg(x.m)}<input type="date" data-i="kd.${i}" value="${isoI(x.m)}" aria-label="Tanggal kirim sebagian"></label></div><select data-i="kb.${i}" aria-label="Jenis kiriman">${["Parsial", "Akhir"].concat(x.sub ? [] : [""]).map(s => `<option value="${s}"${s === x.sub ? " selected" : ""}>${{ Parsial: "Sebagian", Akhir: "Akhir" }[s] || "Biasa"}</option>`).join("")}</select><label class="jd-qp"><input data-i="kq.${i}" inputmode="numeric" value="${x.q || ""}" aria-label="Jumlah kiriman"><span>pcs</span></label></div></div>`).join("");
  const adaS = f.a.filter(x => x.t === "sampel").length, tmb = UR.filter(t => t !== "sew" || !sw.length).filter(t => t === "sampel" ? adaS < subs.length : !f.a.some(x => x.t === t)).filter(t => !jln || UR.indexOf(t) > UR.indexOf(jln.t)).map(t => btn(t === "pola" ? "Pola" : T[t][0], "ftahap", t, "kc")).join("");
  const isi = `${f.baru && f.k !== TK ? `<div class="jd-seg">${[["mundur", "Mundur dari kirim", "mulai paling lambat"], ["maju", "Mulai besok", "selesai secepatnya"]].map(([v, t, s]) => `<button type="button" aria-pressed="${f.mode === v}" data-jd="mode" data-v="${v}">${t}<small>${s}</small></button>`).join("")}</div>` : ""}
    ${wr.map(([w, t, b]) => `<div class="jd-wrn ${w}"><span>${t}</span>${b}</div>`).join("")}${jln ? `<p class="jd-ktr">${T[jln.t][0]} sudah jalan sejak ${tg(jln.lap[0])} menurut laporan harian.</p>` : ""}<div class="jd-tfs">${baris}${kirim}</div>
    <div class="jd-tmb"><span>Tambah</span>${tmb}${belah ? btn("Line kedua", "bagi", "", "kc") : ""}${btn("Kirim sebagian", "krtambah", "", "kc")}${f.cat ? "" : btn("Catatan", "fcat", "", "kc")}</div>
    ${f.mode ? "" : `<label class="jd-ck"><input type="checkbox" data-c="ikut"${f.ikut ? " checked" : ""}><span>Tahap sesudahnya ikut bergeser</span></label>`}`;
  const bars = f.a.map(x => ({ ...x, e: 0, lb: lbT(x) })), nUbah = f.baru ? f.a.filter(x => !x.sd).length : 0;
  return md(`${f.baru ? "Jadwalkan" : "Ubah jadwal"} ${f.n}`, `${rb(f.q)} pcs, ${f.k === TK ? "belum ada tanggal kirim" : `kirim ${hrTg(f.k)}, ${jarak(lagi(f.k))}`}`, isi, { k: "frm", atas: miniGaris(bars, f.kr.map(x => ({ i: x.m, w: "jd-sbg" })).concat(f.k === TK ? [] : [{ i: f.k, w: tl > 0 ? "jd-red" : "" }]), lebarMd(600) - 2), kaki: `${f.psn ? `<p class="jd-psn" role="alert">${e(f.psn)}</p>` : ""}<div class="jd-tot"><div>Selesai<br><b class="${tl > 0 ? "jd-red" : ""}">${f.a.length ? tg(ak) : "-"}</b></div>${btnK(nUbah ? `Simpan ${nUbah} tahap` : "Simpan", "simpan", "", "ut")}</div>` });
}

/* ---------- menyimpan ---------- */
/**
 * Semua tulisan lewat satu rute, simpanJadwalBanyak, dan layarnya baru berubah SESUDAH server menjawab. Tiga akhir yang berbeda:
 *   berhasil      = jawabannya diterapkan, lalu datanya dimuat ulang; Urungkan = kiriman baliknya;
 *   ditolak       = pesannya ditampilkan, isiannya utuh;
 *   tidak sampai  = belum tentu gagal. Kunci kirimnya dipertahankan (rjdKunciIsian_) dan baris yang persis sama dikenali server, jadi Simpan lagi tidak dobel.
 * Baris yang diubah membawa tanggal yang dilihat orangnya (`dari`): kalau sementara itu diubah orang lain, server menolak semuanya.
 */
function panggil(isi, id) {
  return fetch(JM_API_URL, { method: "POST", body: JSON.stringify({ idToken: JM_ID_TOKEN, action: "simpanJadwalBanyak", data: Object.assign({ idPermintaan: id }, isi) }) }).then(r => r.text()).then(t => {
    const j = JSON.parse(t); if (!j || typeof j !== "object") throw new Error("jawaban server tidak terbaca");
    return j.success ? { j } : { tolak: j.error || "Server menolak tanpa menyebut sebabnya." };
  });
}
const barData = id => (JM_DATA.bar || []).find(b => b.id === id), KOL = ["mulai", "selesai", "line", "sub", "qty", "keterangan"];
/** kiriman yang mengembalikan keadaan sebelum `isi`; id baris baru ditambahkan sesudah server menjawab */
function balikan(isi) {
  const simpan = [], kal = [].concat(isi.kalender || []).flatMap(k => k.tanggal).map(t => { const a = (JM_DATA.kalender || {})[t]; return a ? { tanggal: [t], keadaan: a.j, bagian: a.b || [] } : { tanggal: [t], keadaan: "bawaan" }; });
  isi.simpan.filter(b => b.id).forEach(b => { const a = barData(b.id); if (!a) return; const u = { id: b.id, kunci: a.item, dari: { mulai: b.mulai || a.mulai, selesai: b.selesai || a.selesai } }; KOL.forEach(k => { if (punya(b, k)) u[k] = a[k] || ""; }); simpan.push(u); });
  isi.hapus.forEach(id => { const a = barData(id); if (a) simpan.push({ item: a.item, tahap: a.tahap, line: a.line || "", sub: a.sub || "", mulai: a.mulai, selesai: a.selesai, qty: a.qty || "", keterangan: a.keterangan || "" }); });
  return { simpan, hapus: [], kalender: kal };
}
function terapkan(j) {
  const buang = {}; (j.dihapus || []).forEach(id => { buang[id] = 1; }); const ganti = {}; (j.bar || []).forEach(b => { ganti[b.id] = b; });
  JM_DATA.bar = (JM_DATA.bar || []).filter(b => !buang[b.id]).map(b => { const g = ganti[b.id]; delete ganti[b.id]; return g ? Object.assign({}, b, g) : b; }).concat(Object.values(ganti));
  if (j.kalender) JM_DATA.kalender = j.kalender; susunData(JM_DATA);
}
/** aksi = tombol yang terkunci; jadi() = sesudah berhasil; gagal(teks) = tempat pesannya kalau kartunya masih terbuka */
function kirim(aksi, isi, teks, jadi, gagal, urungBoleh = true) {
  if (S.sibuk) return false; isi = { simpan: isi.simpan || [], hapus: isi.hapus || [], kalender: isi.kalender || [] };
  const balik = urungBoleh ? balikan(isi) : null, kenal = new Set((JM_DATA.bar || []).map(b => b.id)), kartu = S.md, id = rjdKunciIsian_("jadwal-papan", isi); S.sibuk = aksi; bersih();
  const tutup = (t, lama) => { if (gagal && S.md === kartu) gagal(t); else pesan(t, false, lama); };
  panggil(isi, id).then(h => {
    S.sibuk = ""; rjdKunciLepas_("jadwal-papan"); if (h.tolak) { tutup(h.tolak, 12000); return; }
    if (balik) { balik.hapus = (h.j.bar || []).map(b => b.id).filter(x => x && !kenal.has(x)); S.urung = balik.simpan.length + balik.hapus.length + balik.kalender.length ? balik : null; } else S.urung = null;
    terapkan(h.j); if (S.md === kartu && jadi) jadi(); pesan(teks, !!S.urung); jmMuat();
  }, () => { S.sibuk = ""; tutup("Belum pasti tersimpan: jawaban server tidak sampai. Periksa sambungan, lalu tekan lagi. Tidak akan tercatat dua kali.", 12000); }).then(gambar);
  return true;
}
const barisKirim_ = (f, x, tahap) => {
  if (x.ti) return null; const q = x.qd ? 0 : x.q || 0;
  if (!x.id) return { item: f.id, tahap, line: x.l || "", sub: x.sub || "", mulai: isoI(x.m), selesai: isoI(x.s), qty: q || "", keterangan: x.ket || "" };
  const a = f.asal[x.id], u = {}; if (x.m !== a.m) u.mulai = isoI(x.m); if (x.s !== a.s) u.selesai = isoI(x.s); if ((x.l || "") !== (a.l || "")) u.line = x.l; if (q !== a.q) u.qty = q || ""; if (x.sub !== a.sub) u.sub = x.sub; if (x.ket !== a.ket) u.keterangan = x.ket;
  return Object.keys(u).length ? Object.assign({ id: x.id, kunci: f.id, dari: { mulai: isoI(a.m), selesai: isoI(a.s) } }, u) : null;
};
const ubahBar = (o, x, m0, s0) => Object.assign({ id: x.id, kunci: o.id, dari: { mulai: isoI(m0), selesai: isoI(s0) } }, x.m !== m0 ? { mulai: isoI(x.m) } : {}, x.s !== s0 ? { selesai: isoI(x.s) } : {});
function cekF(f) {
  const sw = f.a.filter(x => x.t === "sew" && !x.sd && !x.ti); if (sw.some(x => !x.l)) return "Pilih dulu line untuk Sewing."; if (sw.length > 1 && sw.some(x => !(x.q > 0))) return "Isi jumlah di tiap line, atau hapus salah satunya.";
  if (f.a.some(x => x.t === "sampel" && !x.sd && !x.ti && !x.sub)) return "Pilih dulu jenis sampelnya."; if (!f.a.length && f.baru) return "Belum ada tahap yang dijadwalkan.";
  const k = f.a.map(x => [x.t, x.l, x.sub, x.m, x.s].join("|")).concat(f.kr.map(x => ["kirim", x.sub, x.m, x.s].join("|"))), dua = k.find((x, i) => k.indexOf(x) !== i); return dua ? `Ada dua baris ${T[dua.split("|")[0]] ? T[dua.split("|")[0]][0] : "kiriman"} yang persis sama. Ubah salah satunya.` : "";
}

/* ---------- rakit ---------- */
const layar = () => {
  if (!D.order.length && !D.belum.length && !D.line.length) return judul() + `<div class="jd-kartu"><div class="jd-ksg"><b>Belum ada yang bisa dijadwalkan</b>Order baru muncul di sini begitu disetujui.</div></div>` + kaki();
  const tb = `<div class="jd-kartu jd-tbk"><div class="jd-tabs">${[["hari", "Hari ini"], ["order", "Order"], ["bagian", "Bagian"]].map(([v, t]) => `<button type="button" aria-pressed="${S.tab === v}" data-jd="tab" data-v="${v}">${t}</button>`).join("")}</div></div>`, hari = S.tab === "hari";
  return judul() + (L() ? `<div class="jd-bilah">${tb}${alat()}</div>` : tb + (hari && !S.klien && !S.cari ? "" : alat())) + (hari ? vHari() : `<div class="jd-kartu jd-gwk">${navW()}${S.tab === "order" ? vOrder() : kartuBagian()}</div>`) + kaki();
};
const kaki = () => `<div class="jd-kkb">${JM_DATA && JM_DATA.kalenderGalat ? `<p class="jd-red">Kalender libur tidak terbaca (${e(JM_DATA.kalenderGalat)}), jadi hari kerjanya dihitung seperti biasa.</p>` : ""}${JM_BOLEH_TULIS && JM_DATA && !JM_DATA.lama && !JM_DARI_SNAPSHOT ? "<p>Server belum punya penyimpan untuk tampilan ini. Untuk mengubah jadwal, pakai tampilan lama dulu.</p>" : ""}<button type="button" class="jd-tt" data-jd="lama">Buka tampilan lama (cetak, fokus, per tahap)</button></div>`;
const MD = { rinci: () => { const o = ord(S.md[1]); return o && o.a.length ? mRinci(o) : ""; }, belum: mBelum, saring: mSaring, pbag: mBag, kal: mKal, form: mForm, hk: mHK };
const $ = s => document.querySelector(s); let pernah = false, kunciGulir = false;
/** Wadah layar di dalam #jm-isi; wadah kartu dan pesan langsung di body supaya tidak terpotong leluhur yang beranimasi. null = halamannya tidak punya #jm-isi. */
function wadah() {
  const isi = document.getElementById("jm-isi"); if (!isi) return null; let w = document.getElementById("jd-app");
  if (!w) { w = document.createElement("div"); w.id = "jd-app"; w.className = "jd-app"; isi.appendChild(w); }
  ["jd-kartu-akar", "jd-pesan"].forEach(id => { if (document.getElementById(id)) return; const k = document.createElement("div"); k.id = id; k.className = "jd-app"; if (id === "jd-pesan") k.setAttribute("role", "status"); document.body.appendChild(k); });
  document.body.classList.add("jd-baru"); return w;
}
function gambarLayar() { const w = wadah(); if (!w) return; ingatBag.clear(); w.innerHTML = layar(); JM_LIHAT.mode = S.md && S.md[0] === "kal" ? "bulan" : { hari: "harian", order: "artikel", bagian: "tahap" }[S.tab]; }   // hanya di memori: dibaca kotak Cari (RJD_CARI_KINI), pilihan mode tampilan lama tidak ikut berubah
function gambarKartu() {
  const a = document.getElementById("jd-kartu-akar"); if (!a) return; const g = $("#jd-kartu-akar .jd-bd"), y = g ? g.scrollTop : 0, jn = a.dataset.j || "", j = S.md ? S.md[0] : ""; ingatBag.clear(); const h = S.md ? MD[j]() : "";
  if (S.md && !h) S.md = null; a.innerHTML = h; a.dataset.j = h ? j : "";
  if (h && !kunciGulir) { kunciGulir = true; document.body.style.overflow = "hidden"; } else if (!h && kunciGulir) { kunciGulir = false; document.body.style.overflow = ""; }
  if (h) { if (jn === j) $("#jd-kartu-akar .jd-bd").scrollTop = y; else $("#jd-kartu-akar .jd-ttp").focus({ preventScroll: true }); }
}
function gambar() { nanti = false; gambarLayar(); gambarKartu(); }
let jeda; const pesan = (t, u, lama = 8000) => { clearTimeout(jeda); const w = document.getElementById("jd-pesan"); if (!w) return; w.innerHTML = e(t) + (u ? '<button type="button" data-jd="urung">Urungkan</button>' : ""); jeda = setTimeout(bersih, lama); }, bersih = () => { clearTimeout(jeda); const w = document.getElementById("jd-pesan"); if (w) w.innerHTML = ""; };

/* aksi yang mengembalikan false tidak menggambar ulang layar. MENULIS = yang ditolak kalau akun ini tidak boleh mengubah jadwal (tombolnya pun tidak digambar). */
const MENULIS = ["hk", "hks", "hkw", "tmok", "jadwal", "jadwalkan", "ubah", "simpan", "sisa", "urung", "rencana"];
const AKSI = {
  tab: v => { S.tab = v; }, geser: v => { S.w0 += +v; }, ini: () => { S.w0 = sen(HI) - 7; }, hari: v => { S.h = +v; }, hgeser: v => { S.h += +v; }, pbag: () => { S.md = ["pbag"]; }, bag: v => { S.bag = v; S.md = null; },
  kal: () => { S.bl = dt(S.h).getUTCMonth(); S.th = dt(S.h).getUTCFullYear(); S.atur = false; S.md = ["kal"]; }, kalhari: v => { if (S.atur) return AKSI.hk(v + "."); S.h = +v; S.tab = "hari"; S.md = null; }, atur: () => { S.atur = !S.atur; },
  bln: v => { const d = new Date(Date.UTC(S.th, S.bl + +v, 1)); S.bl = d.getUTCMonth(); S.th = d.getUTCFullYear(); },
  buka: v => { bersih(); S.md = ["rinci", v]; }, belum: () => { S.md = ["belum"]; }, saring: () => { S.md = ["saring"]; }, klien: v => { S.klien = v; ingat.clear(); }, tutup: () => { S.md = !S.md ? null : S.md[0] === "form" ? S.f.dari : S.md[0] === "hk" ? S.hk.dari : null; }, luar: (v, t, ev) => ev.target === t && !S.sibuk && S.md[0] !== "form" ? AKSI.tutup() : false,
  order: v => { const t = tujuanOrder(ord(v)); if (!t) { pesan("Order ini tidak bisa dibuka dari sini."); return; } S.md = null; gambarKartu(); rjdCariKe_(t); return false; },
  lama: () => { try { localStorage.setItem(KUNCI_LAMA, "1"); } catch (x) { pesan("Peramban ini tidak mengizinkan menyimpan pilihan."); return false; } location.reload(); return false; },
  muat: () => { jmShow("jm-loading"); jmMuat(); return false; }, rencana: () => { S.md = null; gambarKartu(); jmBukaRencana_(); return false; },

  hk: v => { bersih(); const [d, j] = v.split("."), k = D.kal[d]; S.hk = { d: +d, j: j || (k ? k.j : mgg(+d) ? (D.lapor[d] ? "sebagian" : "libur") : "semua"), b: k ? k.b.slice() : [], n: 1, psn: "", dari: S.md }; S.md = ["hk"]; },
  hkj: v => { S.hk.j = v; }, hkb: v => { const b = S.hk.b; S.hk.b = b.includes(v) ? b.filter(z => z !== v) : b.concat(v); }, hkn: v => { S.hk.n = Math.min(30, Math.max(1, S.hk.n + +v)); },
  hks: () => {
    const h = S.hk; if (h.j === "sebagian" && !h.b.length && !D.lapor[h.d]) { h.psn = "Pilih dulu yang masuk."; return; } const { ub, brb } = hitungHK(h), b = h.j === "sebagian" ? [...new Set(h.b.concat(D.lapor[h.d] || []))].map(z => NAMA[z] || z) : [];
    const teks = `${hrTg(h.d)}${h.j === "libur" && h.n > 1 ? ` sampai ${hrTg(h.d + h.n - 1)}` : ""} ${h.j === "libur" ? "libur" : h.j === "semua" ? "masuk" : "masuk sebagian"}. ${ub.length ? ub.length + " order disesuaikan." : "Jadwal tetap."}`;
    kirim("hks|", { kalender: [{ tanggal: [...Array(h.j === "libur" ? h.n : 1)].map((_, i) => isoI(h.d + i)), keadaan: h.j, bagian: b }], simpan: brb.map(z => ubahBar(z.o, z.x, z.m0, z.s0)) }, teks, () => { S.md = h.dari; }, t => { h.psn = t; });
  },
  hkw: () => { const h = S.hk; kirim("hkw|", { kalender: [{ tanggal: [isoI(h.d)], keadaan: "bawaan" }] }, `${hrTg(h.d)} kembali seperti biasa. Jadwal yang sudah digeser tidak ikut dikembalikan.`, () => { S.md = h.dari; }, t => { h.psn = t; }); },
  tmok: v => { kirim("tmok|" + v, { kalender: [{ tanggal: [isoI(+v)], keadaan: "semua" }] }, `${hrTg(+v)} masuk seperti biasa.`); },

  jadwal: v => { bersih(); S.f = salinF(baru(ord(v))); S.f.dari = ["belum"]; S.md = ["form"]; },
  jadwalkan: v => { AKSI.jadwal(v); S.f.dari = null; },   // dari pekerjaan yang jalan tanpa jadwal: ditutup = kembali ke layarnya, bukan ke daftar
  ubah: v => { bersih(); const o = ord(v); S.f = { id: o.id, n: o.n, q: o.q, k: o.k, mode: "", ikut: true, dari: ["rinci", v], a: o.a.map(x => ({ ...x, lm: lamaX(x) })), kr: o.kr.map(x => ({ ...x })), buang: [], asal: asalF(o) }; S.md = ["form"]; },
  mode: v => { S.f.mode = v; susun(S.f); }, fm: v => { const [i, d] = v.split(".").map(Number); geserF(i, d, 0); }, fl: v => { const [i, d] = v.split(".").map(Number); geserF(i, 0, d); }, fcat: () => { S.f.cat = 1; }, fbuka: v => { S.f.a[+v].sd = 0; },
  pindah: v => gantiLine(S.f, S.f.a.find(z => z.t === "sew"), v),
  bagi: () => { const f = S.f, i = f.a.findIndex(x => x.t === "sew"), x = f.a[i], lain = PIL().filter(l => l.id !== x.l).sort((a, b) => kosongMulai(a.id, f.id) - kosongMulai(b.id, f.id))[0], kp = l => (l || {}).kap || D.lama.sewingTanpaKapasitas; if (!lain) { f.psn = "Tidak ada line lain yang bisa dipilih."; return; } const q = Math.round(x.q * kp(line(x.l)) / (kp(line(x.l)) + kp(lain))); f.a.splice(i + 1, 0, { t: "sew", l: lain.id, q: x.q - q, lm: lamaBawaan("sew", x.q - q, lain.id), sub: "", ket: "", m: x.lap ? HI + 1 : x.m, s: x.s }); x.q = q; x.qd = 0; if (!x.lap) x.lm = lamaBawaan("sew", q, x.l); rapikan(f); },
  fhapus: v => { const f = S.f, x = f.a.splice(+v, 1)[0], s = x.t === "sew" && f.a.find(z => z.t === "sew" && !z.sd && !z.ti); if (x.id) f.buang.push(x.id); if (s) { s.q += x.q; s.qd = s.qd && x.qd ? 1 : 0; s.lm = lamaBawaan("sew", s.q, s.l); } rapikan(f); },
  ftahap: v => {
    const f = S.f, l = v === "sew" ? (PIL().slice().sort((a, b) => kosongMulai(a.id, f.id) - kosongMulai(b.id, f.id))[0] || { id: "" }).id : "", lm = lamaBawaan(v, f.q, l); let i = f.a.findIndex(x => UR.indexOf(x.t) > UR.indexOf(v)); if (i < 0) i = f.a.length;
    const sub = v === "sampel" ? f.a.some(x => x.t === "sampel" && x.sub === "Approval") ? "Photoshoot" : "Approval" : "", x = { t: v, lm, l, q: v === "sew" ? f.q : 0, sub, ket: "", lap: null, sd: 0 }, b = bg(x); x.m = masuk(Math.max(HI + 1, f.a[i - 1] ? f.a[i - 1].s + 1 : f.a[i] ? geser(f.a[i].m, -lm, b) : 0), b); x.s = sampai(x.m, lm, b); f.a.splice(i, 0, x); rapikan(f);
  },
  krtambah: () => { const f = S.f; f.kr.push({ m: masuk(f.k === TK ? HI + 1 : Math.max(HI + 1, f.k - 3), ""), s: 0, sub: "Parsial", q: 0, l: "", ket: "" }); const x = f.kr[f.kr.length - 1]; x.s = x.m; }, krhapus: v => { const x = S.f.kr.splice(+v, 1)[0]; if (x.id) S.f.buang.push(x.id); },
  simpan: () => {
    const f = S.f; f.psn = cekF(f); if (f.psn) return; const isi = { simpan: f.a.map(x => barisKirim_(f, x, NAMA[x.t])).concat(f.kr.map(x => barisKirim_(f, x, KIRIM))).filter(Boolean), hapus: f.buang.slice() };
    if (!isi.simpan.length && !isi.hapus.length) { f.psn = "Belum ada yang berubah."; return; }
    kirim("simpan|", isi, `Jadwal ${f.n} tersimpan.`, () => { S.md = f.baru && f.dari && blm().some(x => !x.f) ? ["belum"] : null; }, t => { f.psn = t; });
  },
  sisa: v => {
    const o = ord(v), n = ked(o).g, simpan = []; let g = 0; if (!n) return;
    UR.forEach(t => { const a = o.a.filter(x => x.t === t && !x.sd && !x.ti), gs = a.map(x => Math.max(g, mundur(x))); a.forEach((x0, i) => { const x = { ...x0 }, b = bg(x), lm = lamaX(x); if (x.lap) x.s = geser(x.s, gs[i], b); else { x.m = geser(x.m, gs[i], b); x.s = sampai(x.m, lm, b); } if (x.m !== x0.m || x.s !== x0.s) simpan.push(ubahBar(o, x, x0.m, x0.s)); }); g = Math.max(g, ...gs); });
    if (simpan.length) kirim("sisa|" + v, { simpan }, `Sisa jadwal ${o.n} digeser ${n} hari.`);
  },
  urung: () => { const u = S.urung; if (!u) return false; S.urung = null; S.md = null; kirim("urung|", u, "Dikembalikan seperti sebelumnya.", null, null, false); }
};

/* ---------- ketukan, ketikan ---------- */
/* Isian yang diubah lalu langsung disusul ketukan tombol: menggambar ulang DI ANTARA jari turun dan naik membuang tombolnya, jadi ketukannya hilang.
   Karena itu gambar ulang sesudah `change` ditunda sebentar, dan selama jari masih turun ditahan sampai ketukannya selesai. */
let nanti = false, tekan = false;
const diSini = t => t && t.closest && t.closest(".jd-app");
function gambarNanti() { nanti = true; setTimeout(() => { if (nanti && !tekan) gambar(); }, 60); }
let terpasang = false;
function pasang() {
  if (terpasang) return; terpasang = true;
  document.addEventListener("pointerdown", () => { tekan = true; }, true);
  ["pointerup", "pointercancel"].forEach(n => document.addEventListener(n, () => { tekan = false; if (nanti) gambarNanti(); }, true));
  document.addEventListener("click", ev => {
    const t = ev.target.closest && ev.target.closest("[data-jd]"); if (!t || !diSini(t) || t.disabled) return; const a = t.dataset.jd, v = t.dataset.v;
    if (S.sibuk && (MENULIS.includes(a) || t.closest(".jd-frm") && a !== "tutup")) return; if (MENULIS.includes(a) && !tulis()) { pesan("Akun ini tidak bisa mengubah jadwal."); return; }
    if (S.f) S.f.psn = ""; if (S.hk) S.hk.psn = ""; if (AKSI[a](v, t, ev) === false) return;
    const sel = t.matches("button") && `[data-jd="${a}"][data-v="${CSS.escape(v || "")}"]`; gambar(); const z = sel && $((S.md ? "#jd-kartu-akar " : "#jd-app ") + sel); if (z) z.focus({ preventScroll: true });
  });
  document.addEventListener("input", ev => { const t = ev.target; if (t.id !== "jd-cari") return; S.cari = t.value; const p = t.selectionStart; gambarLayar(); const c = $("#jd-cari"); if (c) { c.focus({ preventScroll: true }); try { c.setSelectionRange(p, p); } catch (x) { /* jenis isian tanpa pilihan */ } } });
  document.addEventListener("change", ev => {
    const t = ev.target, f = S.f; if (!diSini(t) || (!t.dataset.c && !t.dataset.i)) return; if (f) f.psn = "";
    if (t.dataset.c === "semua") S.semua = t.checked; else if (t.dataset.c === "ikut") f.ikut = t.checked; else {
      const [k, i] = t.dataset.i.split("."), x = k[0] === "k" ? f.kr[+i] : f.a[+i], angka = () => Math.max(0, Number(t.value.replace(/\D/g, "")) || 0); if (!x) return;
      if (k === "l") gantiLine(f, x, t.value); if (k === "b" || k === "kb") x.sub = t.value; if (k === "c") x.ket = t.value.trim(); if (k === "kq") { x.q = angka(); x.qd = 0; } if (k === "kd" && t.value) { const lm = x.s - x.m; x.m = ix(t.value); x.s = x.m + lm; }
      if (k === "m" && t.value) { const ke = ix(t.value); geserF(+i, 0, 0, ke); if (!kerja(ke, bg(x))) f.psn = `${hrTg(ke)} libur untuk ${namaB(bg(x))}, mulainya dipasang ${hrTg(x.m)}.`; }
      if (k === "q") { const ln2 = f.a.filter(z => z.t === "sew" && z !== x && !z.sd && !z.ti), sl = ln2.length === 1 ? ln2[0] : null, tot = sl ? x.q + sl.q : f.q; x.q = Math.min(tot, angka()); x.qd = 0; if (sl) { sl.q = tot - x.q; sl.qd = 0; } [x, sl].forEach(z => { if (z && !z.lap) z.lm = lamaBawaan("sew", z.q, z.l); }); rapikan(f); }
    }
    gambarNanti();
  });
  document.addEventListener("keydown", ev => { if (ev.key === "Escape" && S.md && !S.sibuk && !(window.RJD_CARI && window.RJD_CARI.buka)) { AKSI.tutup(); gambar(); } });
  let lw = innerWidth; addEventListener("resize", () => { if (innerWidth !== lw && pernah) { lw = innerWidth; gambar(); } });
}

/* ---------- yang dipanggil simpro-jadwal.js ---------- */
window.jdAktif_ = function () { try { return localStorage.getItem(KUNCI_LAMA) !== "1"; } catch (x) { return true; } };
/** Menggambar JM_DATA. Kartu yang sedang diisi (form jadwal) tidak digambar ulang oleh data yang datang sendiri: isiannya bisa sedang diketik. */
window.jdGambar_ = function () {
  if (!JM_DATA || !wadah()) return; const lama = HI; susunData(JM_DATA);
  if (!pernah) { pernah = true; pasang(); S.h = HI; S.w0 = sen(HI) - 7; } else if (HI !== lama && S.h === lama) S.h = HI;
  if (document.activeElement && document.activeElement.id === "jd-cari") { const p = document.activeElement.selectionStart; gambarLayar(); const c = $("#jd-cari"); if (c) { c.focus({ preventScroll: true }); try { c.setSelectionRange(p, p); } catch (x) { /* abaikan */ } } } else gambarLayar();
  if (!S.md || S.md[0] !== "form") gambarKartu();
};
/** Nama mode lama (dipakai kotak Cari dan tautan lama) ke tab baru; "bulan" = Hari ini dengan kalendernya terbuka. */
window.jdGantiTab_ = function (mode) { S.tab = { artikel: "order", tahap: "bagian" }[mode] || "hari"; S.md = null; if (JM_DATA && pernah) { if (mode === "bulan") AKSI.kal(); gambar(); } };
/** Muat gagal. true = sudah ditampilkan di sini. Yang sudah tergambar tidak dibuang. */
window.jdGalatMuat_ = function (teks) {
  const w = wadah(); if (!w) return false; pasang();
  if (JM_DATA) { jmStatusData_("Tidak bisa memperbarui dari server (" + teks + "). Yang tampil data sebelumnya."); return true; }
  w.innerHTML = `<div class="jd-jdl"><h1>Jadwal produksi</h1></div><div class="jd-kartu"><div class="jd-ksg" role="alert"><b>Jadwalnya tidak bisa dimuat</b>${e(teks)}<div>${btn("Coba lagi", "muat", "", "ut")}</div></div></div>`; return true;
};
window.jdPesan_ = function (t) { wadah(); pesan(t); };
/** Di tampilan lama: jalan kembali ke tampilan baru. */
window.jdBalik_ = function () {
  const isi = document.getElementById("jm-isi"); if (!isi || document.getElementById("jd-balik")) return;
  const b = document.createElement("div"); b.id = "jd-balik"; b.className = "jd-balik"; b.innerHTML = "<span>Ini tampilan lama.</span><button type=\"button\">Kembali ke tampilan baru</button>";
  b.querySelector("button").onclick = function () { try { localStorage.removeItem(KUNCI_LAMA); } catch (x) { /* abaikan */ } location.reload(); }; isi.insertBefore(b, isi.firstChild);
};
window.__jdUji = { S, D, AKSI, ked, ord, beban, ix, isoI, tg, hk, lamaX, kerja, hitungHK, selesaiKah, baru, blm, kosongMulai, teksKosong, get HI() { return HI; } };   // dibaca harness saja
})();
