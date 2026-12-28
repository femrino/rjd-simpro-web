/* ============================================================
   SIMPRO -- simpro-gelar.js (26 Des 2026; Femri: "ya" atas rencana gelar di halaman Cutting + lembar gelar, lapis per warna dibagi otomatis)
   RENCANA GELAR: marker mana digelar berapa lapis, sudah berapa, tinggal berapa. SATU hitungan untuk tiga halaman, supaya angkanya tidak bisa berbeda:
     Cutting per roll (kartu "Rencana gelar" dan kartu roll), Cetak (jenis=rencanagelar), dan kartu Marker di Produksi (pembagian per warna).

   Berkas ini hanya menghitung: tidak menyentuh layar, tidak mengirim apa pun, tidak menyimpan apa pun. Masukannya jawaban getMarkerPO (butuh gs yang
   mengirim qtyWarna per barang dan lapisWarna per marker; tanpa itu grAda_ = false dan rencananya tidak ditampilkan, bukan ditampilkan salah).

   LAPIS PER WARNA. Yang disimpan di marker tetap satu angka untuk semua warna (Rencana Lapis, keputusan 16 Des 2026). Bagiannya per warna:
     1. kalau pembuat marker mengaturnya sendiri (rencanaWarna) dan jumlahnya sama dengan Rencana Lapis serta semua warnanya masih ada di order -> itu;
     2. selain itu dihitung (grBagi_): jumlah tiap marker tetap, tidak ada warna yang lebih selama masih bisa dihindari, lalu selisihnya dibuat serata mungkin.
        Kelebihan didahulukan sejak 28 Des 2026: marker dibuat satu-satu, jadi rencananya sering belum lengkap. Hanya meratakan selisih memberi 6 lapis isi S sampai
        3XL ke warna yang ordernya terbesar (4 dan 2, lebih 2 pcs) sementara warna ketiga tidak dapat apa-apa, padahal 2, 2, 2 tidak lebih sama sekali.
   Bagian ini SENGAJA tidak melihat yang sudah digelar: kelebihan di satu warna tidak boleh mengurangi jatah warna lain.
   Yang sudah digelar dibaca terpisah (lapisWarna), jadi "sisa" bisa minus: itu lapis yang lebih dari rencana.

   Awalan gr. PENJAGA: uji/jalan279.py (layar) dan uji/uji-gelar.js (hitungan).
   ============================================================ */

function grN_(s) { return String(s === null || s === undefined ? "" : s).trim().toLowerCase().replace(/\s+/g, " "); }
function grKunciBarang_(x) { return [x.brand, x.artikel, x.style].map(grN_).join("|"); }
function grSen_(x) { return Math.round((Number(x) + Number.EPSILON) * 100) / 100; }
/** Meter kain per lapis, allowance ikut: sama dengan yang dihitung server saat gelaran dicatat. */
function grPerLapis_(m) { return Number(m.panjangMarker) + Number(m.allowancePerLapis || 0); }
/** Server sudah mengirim bahannya? */
function grAda_(d) { return !!(d && (d.daftarItem || []).some(function (it) { return it.qtyWarna; })); }

/**
 * Membagi lapis ke warna. M = [{ n: jumlah lapis, q: { size: pcs per lapis } }], W = [{ size: pcs yang masih perlu dipotong }] per warna.
 * -> [[lapis warna 0, lapis warna 1, ...] per marker]; tiap baris berjumlah tepat n.
 * Dua titik mulai (sebanding dengan jumlah order, dan "sebanyak yang muat tanpa lebih"), diperbaiki sampai tidak ada pemindahan yang mengecilkan jumlah
 * kuadrat selisih (perbaiki), lalu sampai tidak ada yang mengurangi kelebihan (hemat); dipakai yang kelebihannya paling sedikit, lalu yang paling rata. Pemindahan berpasangan (marker a dari warna 1 ke 2, marker b sebaliknya) perlu karena
 * rasio bertangga: memindahkan satu marker saja selalu tampak lebih buruk.
 */
function grBagi_(M, W) {
  const nW = W.length, nM = M.length;
  if (!nW) return M.map(function () { return []; });
  if (nW === 1) return M.map(function (m) { return [m.n]; });
  const Z = []; M.forEach(function (m) { Object.keys(m.q).forEach(function (z) { if (Number(m.q[z]) && Z.indexOf(z) === -1) Z.push(z); }); });
  const q = M.map(function (m) { return Z.map(function (z) { return Number(m.q[z]) || 0; }); }), o = W.map(function (w) { return Z.map(function (z) { return Number(w[z]) || 0; }); });
  const selisih = function (L) { return W.map(function (_, w) { return Z.map(function (_z, z) { let t = -o[w][z]; for (let m = 0; m < nM; m++) t += L[m][w] * q[m][z]; return t; }); }); };
  const nilai = function (D) { let t = 0; D.forEach(function (d) { d.forEach(function (x) { t += x * x; }); }); return t; };
  /** Bilangan bulat yang sebanding dengan bobot b dan berjumlah n (sisa terbesar). */
  const banding = function (n, b) {
    const t = b.reduce(function (x, y) { return x + y; }, 0), f = b.map(function (x) { return t > 0 ? n * x / t : n / nW; }), a = f.map(Math.floor); let s = n - a.reduce(function (x, y) { return x + y; }, 0);
    f.map(function (x, i) { return [x - a[i], i]; }).sort(function (x, y) { return y[0] - x[0] || x[1] - y[1]; }).forEach(function (x) { if (s > 0) { a[x[1]]++; s--; } }); return a;
  };
  const bobot = function (m, S) { return S.map(function (s) { let t = 0; q[m].forEach(function (k, z) { if (k) t += Math.max(0, s[z]); }); return t; }); };
  const mulaiBanding = function () { return M.map(function (m, i) { return banding(m.n, bobot(i, o)); }); };
  const mulaiMuat = function () {   // marker berisi size terbanyak dulu, tiap warna sebanyak yang tidak melebihi ordernya; kelebihannya dibagi sebanding
    const S = o.map(function (x) { return x.slice(); }), L = M.map(function () { return new Array(nW).fill(0); });
    M.map(function (m, i) { return i; }).sort(function (a, b) { return q[b].filter(Boolean).length - q[a].filter(Boolean).length || a - b; }).forEach(function (m) {
      const muat = S.map(function (s) { let t = Infinity; q[m].forEach(function (k, z) { if (k) t = Math.min(t, Math.floor(s[z] / k)); }); return t === Infinity ? 0 : Math.max(0, t); }), jml = muat.reduce(function (x, y) { return x + y; }, 0);
      if (jml >= M[m].n) L[m] = banding(M[m].n, muat); else { const s = banding(M[m].n - jml, bobot(m, S)); L[m] = muat.map(function (x, w) { return x + s[w]; }); }
      L[m].forEach(function (l, w) { q[m].forEach(function (k, z) { S[w][z] -= k * l; }); });
    });
    return L;
  };
  /* jarak[m][n] = kuadrat beda isi marker m dan n; kolom terakhir = kuadrat isi m sendiri. Memindahkan v dari warna a ke b mengubah nilai sebesar 2v.(Db-Da) + 2v.v. */
  const jarak = q.map(function (v) { return q.concat([Z.map(function () { return 0; })]).map(function (u) { let t = 0; for (let z = 0; z < v.length; z++) t += (v[z] - u[z]) * (v[z] - u[z]); return t; }); });
  const perbaiki = function (L) {
    const D = selisih(L); let putaran = 0, maju = true;
    const pindah = function (a, b, v) { for (let z = 0; z < v.length; z++) { D[a][z] -= v[z]; D[b][z] += v[z]; } };
    while (maju && putaran++ < 400) {
      maju = false; let t0 = -1e-9, k = null;
      for (let a = 0; a < nW; a++) for (let b = 0; b < nW; b++) {
        if (a === b) continue;
        const g = q.map(function (v) { let t = 0; for (let z = 0; z < v.length; z++) t += v[z] * (D[b][z] - D[a][z]); return 2 * t; });
        for (let m = 0; m < nM; m++) {
          if (!L[m][a]) continue;
          const t = g[m] + 2 * jarak[m][nM]; if (t < t0) { t0 = t; k = [a, b, m, -1]; }
          for (let n = 0; n < nM; n++) { if (n === m || !L[n][b]) continue; const u = g[m] - g[n] + 2 * jarak[m][n]; if (u < t0) { t0 = u; k = [a, b, m, n]; } }
        }
      }
      if (!k) break;
      const a = k[0], b = k[1], m = k[2], n = k[3]; maju = true;
      if (n < 0) { L[m][a]--; L[m][b]++; pindah(a, b, q[m]); } else { L[m][a]--; L[m][b]++; L[n][b]--; L[n][a]++; pindah(a, b, q[m].map(function (x, z) { return x - q[n][z]; })); }
    }
    return { L: L, t: nilai(D) };
  };
  /** Lebih dulu yang kelebihannya paling sedikit, baru yang selisihnya paling rata. Tidak pernah menambah kelebihan titik mulainya. */
  const hemat = function (L) {
    const D = selisih(L), lebih = function (x) { return x > 0 ? x : 0; }; let putaran = 0, e = 0; D.forEach(function (d) { d.forEach(function (x) { e += lebih(x); }); });
    while (putaran++ < 400) {
      let e0 = 0, t0 = -1e-9, k = null;
      const coba = function (a, b, m, n) {
        let de = 0, dt = 0; for (let z = 0; z < Z.length; z++) { const v = q[m][z] - (n < 0 ? 0 : q[n][z]); if (!v) continue; const x = D[a][z], y = D[b][z]; de += lebih(x - v) - lebih(x) + lebih(y + v) - lebih(y); dt += 2 * v * (y - x + v); }
        if (de < e0 || de === e0 && dt < t0) { e0 = de; t0 = dt; k = [a, b, m, n]; }
      };
      for (let a = 0; a < nW; a++) for (let b = 0; b < nW; b++) if (a !== b) for (let m = 0; m < nM; m++) if (L[m][a]) { coba(a, b, m, -1); for (let n = 0; n < nM; n++) if (n !== m && L[n][b]) coba(a, b, m, n); }
      if (!k) break;
      const a = k[0], b = k[1], m = k[2], n = k[3]; e += e0; L[m][a]--; L[m][b]++; if (n >= 0) { L[n][b]--; L[n][a]++; }
      for (let z = 0; z < Z.length; z++) { const v = q[m][z] - (n < 0 ? 0 : q[n][z]); D[a][z] -= v; D[b][z] += v; }
    }
    return { L: L, e: e, t: nilai(D) };
  };
  let baik = null; [mulaiMuat, function () { return perbaiki(mulaiMuat()).L; }, function () { return perbaiki(mulaiBanding()).L; }].forEach(function (f) { if (baik && !baik.t) return; const h = hemat(f()); if (!baik || h.e < baik.e || h.e === baik.e && h.t < baik.t) baik = h; });
  return baik.L;
}

/** Bagian per warna yang diatur orang, kalau masih berlaku: { warna order: lapis } atau null. */
function grAturan_(m, warna) {
  const r = m.rencanaWarna, n = Number(m.rencanaLapis) || 0; if (!r || typeof r !== "object" || !n || warna.length < 2) return null;
  const a = {}; let t = 0, asing = false; warna.forEach(function (w) { a[w] = 0; });
  Object.keys(r).forEach(function (k) { const v = Number(r[k]) || 0, w = warna.filter(function (x) { return grN_(x) === grN_(k); })[0]; if (!v) return; if (w === undefined) asing = true; else { a[w] += v; t += v; } });
  return !asing && t === n ? a : null;
}
/** Lapis yang sudah digelar di satu warna. */
function grSudah_(m, warna) { const p = m.lapisWarna || {}; return Object.keys(p).reduce(function (t, k) { return t + (grN_(k) === grN_(warna) ? Number(p[k]) || 0 : 0); }, 0); }

/**
 * Bagian per warna untuk semua marker satu barang + kain + panel.
 * marker: [{ idMarker, rencanaLapis, rencanaWarna, lapisWarna, susunanSize }], barang: { warna: [], qtyWarna: { warna: { size: n } } }
 * -> { idMarker: { warna: lapis } }. Marker tanpa rencana tidak ada di jawabannya; yang sudah telanjur digelar mengurangi kebutuhan warnanya.
 */
function grPerWarna_(marker, barang) {
  const warna = barang.warna || [], hasil = {}, butuh = warna.map(function (w) { return Object.assign({}, (barang.qtyWarna || {})[w] || {}); }), bebas = [];
  const pakai = function (i, m, l) { Object.keys(m.susunanSize || {}).forEach(function (z) { const x = Number(m.susunanSize[z]) || 0; if (x && l) butuh[i][z] = (Number(butuh[i][z]) || 0) - x * l; }); };
  marker.forEach(function (m) {
    const n = Number(m.rencanaLapis) || 0;
    if (!n) { warna.forEach(function (w, i) { pakai(i, m, grSudah_(m, w)); }); return; }
    const a = grAturan_(m, warna); if (!a) { bebas.push(m); return; }
    hasil[m.idMarker] = a; warna.forEach(function (w, i) { pakai(i, m, a[w]); });
  });
  const L = grBagi_(bebas.map(function (m) { return { n: Number(m.rencanaLapis), q: m.susunanSize || {} }; }), butuh);
  bebas.forEach(function (m, i) { const o = {}; warna.forEach(function (w, k) { o[w] = L[i][k] || 0; }); hasil[m.idMarker] = o; });
  return hasil;
}

/**
 * Marker satu barang, dikelompokkan per kain dan panel: satu kelompok = yang bersama-sama menutup jumlah order yang sama. -> [{ kain, panel, marker: [] }]
 * Marker order lama bukan rencana siapa pun di sini, jadi hanya ikut kalau sudah dipakai menggelar order ini (atau ada di juga = isian yang belum disimpan).
 */
function grKelompok_(d, it, juga) {
  const kk = (it.jenisKain && it.jenisKain.length ? it.jenisKain : d.jenisKain || []).filter(function (x) { return grN_(x); }), kunci = grKunciBarang_(it), a = [];
  (d.marker || []).forEach(function (m) {
    const st = grN_(m.status); if (st === "batal" || st === "digantikan" || !(Number(m.pcsPerLapis) > 0) || grKunciBarang_(m) !== kunci) return;
    if (m.warisan && !Object.keys(m.lapisWarna || {}).length && !(juga && juga[m.idMarker])) return;
    const kain = grN_(m.jenisKain) ? m.jenisKain : kk.length === 1 ? kk[0] : ""; if (!kain) return;   // tanpa nama kain = kain satu-satunya; kalau kainnya dua, tidak ditebak
    let g = a.filter(function (x) { return grN_(x.kain) === grN_(kain) && grN_(x.panel) === grN_(m.komponen); })[0];
    if (!g) a.push(g = { kain: String(kain).trim(), panel: String(m.komponen || "").trim(), marker: [] });
    g.marker.push(m);
  });
  return a;
}
/** Rencana satu barang + kelompok + warna; null = tidak ada yang bisa disebut. Isinya diuraikan di grRencana_. */
function grSatu_(d, it, g, warna, tambah) {
  const w = (it.warna || []).filter(function (x) { return grN_(x) === grN_(warna); })[0], T = tambah || {}; if (w === undefined || !it.qtyWarna) return null;
  const P = grPerWarna_(g.marker, it), order = it.qtyWarna[w] || {}, jadi = {}, beda = {};
  const baris = g.marker.map(function (m) {
    const r = P[m.idMarker] ? P[m.idMarker][w] || 0 : null, s = grSudah_(m, w) + (Number(T[m.idMarker]) || 0), hit = r === null ? s : r;
    Object.keys(m.susunanSize || {}).forEach(function (z) { const x = (Number(m.susunanSize[z]) || 0) * hit; if (x) jadi[z] = (jadi[z] || 0) + x; });
    return { m: m, rencana: r, sudah: s, sisa: r === null ? 0 : r - s };
  }).filter(function (b) { return b.rencana !== 0 || b.sudah; })   // rencananya ada, tapi bukan untuk warna ini
    .sort(function (a, b) { return grPerLapis_(b.m) - grPerLapis_(a.m); });
  if (!baris.length) return null;
  Object.keys(order).concat(Object.keys(jadi)).forEach(function (z) { const x = (jadi[z] || 0) - (Number(order[z]) || 0); if (x) beda[z] = x; });
  const jml = function (f) { return baris.reduce(function (t, b) { return t + f(b); }, 0); }, isi = function (o) { return Object.keys(o).reduce(function (t, z) { return t + (Number(o[z]) || 0); }, 0); };
  return { nama: grNamaBarang_(it, d.daftarItem || []), kain: g.kain, panel: g.panel, warna: w, baris: baris, order: order, jadi: jadi, beda: beda, lapis: jml(function (b) { return b.rencana || 0; }), sudah: jml(function (b) { return b.rencana === null ? 0 : Math.min(b.sudah, b.rencana); }),
    meter: grSen_(jml(function (b) { return grPerLapis_(b.m) * (b.rencana || 0); })), pcs: isi(jadi), pcsOrder: isi(order), tanpa: baris.filter(function (b) { return b.rencana === null; }).length, atur: g.marker.some(function (m) { return grAturan_(m, it.warna || []); }) };
}
/**
 * Rencana gelar satu kain dan satu warna, satu isi per barang dan panel. [] = tidak ada yang bisa disebut.
 * d = jawaban getMarkerPO; tambah = { idMarker: lapis } yang sudah diisi di layar tapi belum disimpan.
 * -> [{ nama, kain, panel, warna, baris: [{ m, rencana (null = belum direncanakan), sudah, sisa }] (terpanjang dulu), order: {size: n}, jadi: {size: n},
 *      beda: {size: n}, lapis, sudah, meter, pcs, pcsOrder, tanpa: jumlah marker tanpa rencana, atur: pembagian warnanya diatur orang }]
 */
function grRencana_(d, kain, warna, tambah) {
  if (!grAda_(d)) return [];
  const a = []; d.daftarItem.forEach(function (it) { grKelompok_(d, it, tambah).forEach(function (g) { const r = grN_(g.kain) === grN_(kain) ? grSatu_(d, it, g, warna, tambah) : null; if (r) a.push(r); }); });
  return a;
}
/** Style, atau artikel + style kalau ada dua barang ber-style sama. */
function grNamaBarang_(it, semua) {
  const s = String(it.style || "").trim(), a = String(it.artikel || "").trim(); if (!s) return a || "Tanpa nama";
  return semua.filter(function (x) { return grN_(x.style) === grN_(s); }).length > 1 ? (a + " " + s).trim() : s;
}

/**
 * Saran isi satu roll: marker menurut urutan rencana (yang panjang dulu), tiap marker sebanyak yang muat dan yang masih perlu; ujung roll diisi marker yang lebih pendek.
 * baris: hasil grRencana_ (boleh digabung beberapa barang), ruang = panjang yang masih ada, satu(m) = panjang per lapis dalam satuan yang sama.
 * -> [{ m, l }], paling banyak tiga marker.
 */
function grSaran_(baris, ruang, satu) {
  const out = []; let s = Number(ruang) || 0;
  baris.filter(function (b) { return b.sisa > 0; }).slice().sort(function (a, b) { return grPerLapis_(b.m) - grPerLapis_(a.m); }).forEach(function (b) {
    const p = satu(b.m); if (out.length > 2 || !(p > 0)) return; const l = Math.min(b.sisa, Math.floor(s / p + 1e-9)); if (l > 0) { out.push({ m: b.m, l: l }); s -= l * p; }
  });
  return out;
}

/** "S kurang 2, L lebih 3"; "" = pas semua. urut = urutan size. */
function grBedaTeks_(beda, urut) {
  const Z = urut.filter(function (z) { return beda[z]; }).concat(Object.keys(beda).filter(function (z) { return urut.indexOf(z) === -1; }));
  return Z.map(function (z) { return z + (beda[z] < 0 ? " kurang " : " lebih ") + Math.abs(beda[z]).toLocaleString("id-ID"); }).join(", ");
}

/**
 * Tumpukan untuk digambar: rasio bertangga (yang pendek bagian dari yang panjang) -> tiap size mendapat lebar dari selisih panjang antar marker.
 * M = [marker] -> { potong: [{ z, n, p }] urut dari ujung, isi: { idMarker: jumlah potong } } atau null kalau tidak bertangga.
 */
function grTangga_(M) {
  const a = M.slice().sort(function (x, y) { return grPerLapis_(x) - grPerLapis_(y); }), potong = [], isi = {}; let lama = {}, pj = 0;
  for (let i = 0; i < a.length; i++) {
    const q = a[i].susunanSize || {}, baru = [], p = grPerLapis_(a[i]);
    if (Object.keys(lama).some(function (z) { return (Number(q[z]) || 0) < lama[z]; })) return null;
    Object.keys(q).forEach(function (z) { const n = (Number(q[z]) || 0) - (lama[z] || 0); if (n > 0) baru.push([z, n]); });
    if (baru.length && !(p > pj)) return null;
    const jml = baru.reduce(function (t, x) { return t + x[1]; }, 0); baru.forEach(function (x) { potong.push({ z: x[0], n: x[1], p: grSen_((p - pj) * x[1] / jml) }); });
    isi[a[i].idMarker] = potong.length; if (baru.length) pj = p; lama = {}; Object.keys(q).forEach(function (z) { if (Number(q[z])) lama[z] = Number(q[z]); });
  }
  return { potong: potong, isi: isi };
}

if (typeof module === "object" && module.exports) module.exports = { grBagi_: grBagi_, grPerWarna_: grPerWarna_, grKelompok_: grKelompok_, grSatu_: grSatu_, grRencana_: grRencana_, grSaran_: grSaran_, grBedaTeks_: grBedaTeks_, grTangga_: grTangga_, grAturan_: grAturan_, grAda_: grAda_ };
