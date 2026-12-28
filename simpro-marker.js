/* ============================================================
 * MARKER DAN POTONG ULANG (16 Des 2026; Femri memilih opsi B: dengan rencana lapis)
 * ============================================================
 * Hanya dimuat di /p/produksi.html, SESUDAH simpro-form-produksi.js (fpKisi_, fpGambar_, FP_PO) dan SEBELUM simpro-spk.js. Menggantikan form Marker
 * (tabel baris, form satuan, pratinjau) dan form Catat Gelaran. Form lama itu tetap ada: yang terbuka kalau berkas ini gagal dimuat, dan lewat
 * "Buka form lama" untuk yang jarang (semua marker lintas order, batalkan banyak sekaligus, gelaran tanpa roll).
 *
 * Tiga kartu di #pd-ml:
 *   marker   = marker baru satu order, atau membetulkan satu marker (m.ubah). Satu kartu untuk semua barang dan kainnya, sekali simpan.
 *   mkrinci  = satu marker: susunan, lapis, lampiran, batalkan, betulkan.
 *   mkulang  = potong ulang (ganti panel cacat) atau panel klien: memakai kain, tidak menambah baju.
 * Daftar markernya tampil di langkah "Pola dan marker" pada rincian order (mkLangkah_) dan di tab Marker (mkTab_).
 *
 * Yang dijaga:
 *  - Lapis = RENCANA, semua warna sekaligus. Papan "kurang / lebih" hanya menghitung marker dengan barang, kain, dan panel yang sama: marker kain
 *    pelapis tidak menutup kekurangan kain utama. Marker tanpa rencana dihitung dari yang sudah digelar; yang tidak punya keduanya DISEBUT.
 *  - Satu marker satu kiriman (lampirannya besar), tiap marker punya ID Permintaan sendiri sejak kotaknya dibuat. Gagal di tengah: yang sudah
 *    tersimpan keluar dari kartu, sisanya tinggal dan bisa disimpan lagi tanpa tercatat dua kali.
 *  - Membetulkan: hanya nama, lapis, catatan, atau lampiran -> lengkapiMarker (ID tetap, gelaran tidak tersentuh). Selain itu -> revisi, yang
 *    lama ditandai sudah diganti. Nama saja: tombol Ganti di rincian marker (mkNamaGanti_, 17 Des 2026).
 *  - Warnanya lebih dari satu = kurang dan lebih dilihat PER WARNA, dan rasionya bisa disarankan dari order (bagian 3c, 28 Des 2026).
 *  - Allowance kosong dikirim 0. Server mengisi 0,02 kalau kosong, dan 62 dari 63 marker sejak November memakai 0.
 *  - Lebar di bawah 10 dibaca meter (1,44 = 144 cm), dan itu disebut di samping kotaknya.
 *
 * Hak: marker = bagian pola (tab "marker"), potong ulang = bagian cutting (tab "gelar"); bagian lain hanya melihat.
 * Semua kelas berawalan mk-; gayanya di simpro-marker.css. PENJAGA: uji/jalan247.py; servernya segmen FX di uji-gs.js. */

const MK_ADA = typeof PD_AKSI === "object" && typeof FP_PO === "object";
const MK_PANJANG = 15, MK_ALLOW = 0.5, MK_LEBAR = 400, MK_LAPIS = 1000, MK_BERKAS = 8 * 1024 * 1024;   // sama dengan BATAS_* di konstanta-bersama.js
const MK_S = { lihat: {}, lama: {} };   // lihat[kunci] = daftar yang dibuka; lama[tab] = form lama sedang dipakai

/* ---------- pembantu ---------- */

function mkRp_(n, d) { return (Number(n) || 0).toLocaleString("id-ID", { maximumFractionDigits: d === undefined ? 2 : d }); }
function mkM_(n) { return (Number(n) || 0).toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
/** Koma dan titik sama-sama desimal. Kosong = 0, tidak terbaca = NaN. */
function mkDes_(t) { const s = pdT_(t).replace(/\s/g, ""); return s === "" ? 0 : /^\d+([.,]\d*)?$|^[.,]\d+$/.test(s) ? Number(s.replace(",", ".")) : NaN; }
function mkKotak_(n) { return Number(n) ? String(n).replace(".", ",") : ""; }
function mkCm_(t) { const n = mkDes_(t); return n > 0 && n < 10 ? Math.round(n * 1000) / 10 : n; }
function mkNorm_(s) { return pdT_(s).toLowerCase().replace(/\s+/g, " "); }
function mkKunci_(x) { return [x.brand, x.artikel, x.style].map(mkNorm_).join("|"); }
function mkNamaBarang_(x) { return pdT_(x.style) || pdT_(x.artikel) || "Tanpa nama"; }
function mkUrl_(t) { return pdT_(t).split(/\s*;\s*/).filter(Boolean); }
/** Lapis yang dihitung: rencananya, atau yang sudah digelar kalau lebih banyak. 0 = belum ada keduanya. */
function mkLapis_(x) { return Math.max(Number(x.rencanaLapis) || 0, Number(x.lapisDigelar) || 0); }
function mkSusun_(q) { return '<span class="mk-sz">' + fpUkuranUrut_(Object.keys(q || {}).filter(function (s) { return Number(q[s]) > 0; })).map(function (s) { return '<u>' + pdE_(s) + ' ' + pdN_(q[s]) + '</u>'; }).join(" ") + '</span>'; }
function mkPcs_(q) { return fpJumlah_(Object.keys(q || {}), function (s) { return q[s]; }); }
function mkSiapa_(po) { const n = pdNamaPO_(pdPO_(po), po); return pdE_(n.nama) + ' &#183; ' + fpNoPO_(po, n.nama); }

/* ---------- data satu order ---------- */

function mkX_(po) { return pdBagianPO_(po, "marker"); }
/** Muat ulang di belakang layar, kecuali yang ada baru saja tiba. */
function mkMuat_(po, paksa) {
  const X = mkX_(po);
  if (X.jalan && !paksa) return;
  if (!paksa && X.d && !X.basi && Date.now() - (X.jam || 0) < PD_SEGAR_LAMA_MS) return;
  pdMuatPO_(po, 0, "marker");
}
/** Data yang boleh dipakai kartu baru. Sesudah menyimpan, yang lama ditahan: nama otomatis dari daftar lama akan bertabrakan dengan yang baru tersimpan. */
function mkData_(po) { const X = mkX_(po); return X.d && !X.basi ? X.d : null; }
/** Barang di order ini beserta markernya. Marker yang nama barangnya sudah diubah di Edit PO tetap tampil, di kelompok terakhir. */
function mkBarang_(d) {
  const a = ((d && d.daftarItem) || []).map(function (it, i) { return { i: i, it: it, k: mkKunci_(it), nama: mkNamaBarang_(it), mk: [] }; }), lain = [];
  const kembar = {}; a.forEach(function (g) { const n = mkNorm_(g.nama); kembar[n] = (kembar[n] || 0) + 1; });
  a.forEach(function (g) { if (kembar[mkNorm_(g.nama)] > 1) g.nama = [pdT_(g.it.artikel), pdT_(g.it.style)].filter(Boolean).join(" "); });
  ((d && d.marker) || []).forEach(function (x) { const g = a.filter(function (y) { return y.k === mkKunci_(x); })[0]; if (g) g.mk.push(x); else lain.push(x); });
  if (lain.length) a.push({ i: -1, it: null, k: "", nama: "Nama barangnya sudah diubah", mk: lain });
  return a;
}
function mkCari_(po, id) { return ((mkX_(po).d || {}).marker || []).filter(function (x) { return x.idMarker === id; })[0] || null; }

/* ============================================================
 * 1. DAFTAR MARKER (rincian order dan tab Marker)
 * ============================================================ */

function mkStatus_(x) {
  const r = Number(x.rencanaLapis) || 0, g = Number(x.lapisDigelar) || 0;
  return r && g ? pdN_(g) + " dari " + pdN_(r) + " lapis" : g ? pdN_(g) + " lapis digelar" : r ? pdN_(r) + " lapis" : Number(x.dipakaiGelaran) ? pdN_(x.dipakaiGelaran) + " gelaran" : "belum dipakai";
}
function mkBaris_(po, x, kain) {
  return '<button class="mk-r" data-pd="mkRinci" data-v="' + pdE_(x.idMarker + "|" + po) + '" type="button"><b>' + pdE_(x.kodeMarker || x.idMarker) + '</b><em>' + mkM_(x.panjangMarker) + ' m</em>' + pdIkon_("kanan", 16) +
    '<small>' + (kain && x.jenisKain ? pdE_(x.jenisKain) + " &#183; " : "") + (x.komponen ? pdE_(x.komponen) + " &#183; " : "") + mkSusun_(x.susunanSize) + (x.warisan ? ' <i>dari ' + pdE_(x.poAsal) + '</i>' : "") + '</small><small>' + mkStatus_(x) + '</small></button>';
}
/** Semua barang dengan markernya. Yang diwarisi dari order lama tersembunyi di belakang satu tautan selama barang itu punya marker sendiri. */
function mkDaftar_(po, d, ringkas, santai) {
  const boleh = pdBoleh_("marker");
  return mkBarang_(d).map(function (g) {
    const kain = pdUnik_(g.mk.map(function (x) { return pdT_(x.jenisKain); })), sendiri = g.mk.filter(function (x) { return !x.warisan; }), waris = g.mk.filter(function (x) { return x.warisan; });
    const kunci = po + "|" + g.i, buka = !!MK_S.lihat[kunci], batas = ringkas ? 4 : 12, utama = sendiri.length ? sendiri : waris;
    const tampil = buka ? g.mk.slice().sort(function (a, b) { return (a.warisan ? 1 : 0) - (b.warisan ? 1 : 0); }) : utama.slice(0, batas), sisa = g.mk.length - tampil.length;
    const ket = g.mk.length ? [kain.length === 1 ? pdE_(kain[0]) : kain.length ? kain.length + " kain" : "", g.mk.length + " marker"].filter(Boolean).join(", ") : [pdE_(((g.it && g.it.jenisKain) || []).join(", ")), "belum ada marker"].filter(Boolean).join(", ");
    return '<div class="mk-brg"><div class="mk-brgh"><div><b>' + pdE_(g.nama) + '</b><small>' + ket + '</small></div>' + (boleh && g.it ? pdTombol_(g.mk.length ? "Tambah" : "Buat marker", "mkBaru", g.i + "|" + po, "pd-kc" + (g.mk.length || santai ? "" : " pd-ut")) : "") + '</div>' +
      tampil.map(function (x) { return mkBaris_(po, x, kain.length > 1); }).join("") + mkWarnaTaut_(po, d, g) +
      (sisa > 0 || buka && g.mk.length > utama.slice(0, batas).length ? '<button class="mk-lg" data-pd="mkLihat" data-v="' + pdE_(kunci) + '" type="button">' + (buka ? "Ringkas" : sendiri.length && waris.length === sisa ? pdN_(sisa) + " marker dari order sebelumnya" : "Lihat " + pdN_(sisa) + " lainnya") + '</button>' : "") + '</div>';
  }).join("");
}
/** Langkah "Pola dan marker" di rincian order. lanjut = sudah mulai dipotong, beres = sudah dipotong semua, pola = tahap polanya tercatat selesai;
 *  lama = langkah dari catatan pola, dipakai kalau order ini belum punya rincian barang. */
function mkLangkah_(po, lanjut, beres, pola, lama) {
  const X = mkX_(po), tg = pdTungguLangkah_("Pola dan marker", X, po, "marker"); if (tg) return tg;
  const a = mkBarang_(X.d).filter(function (g) { return g.it; }), ada = a.filter(function (g) { return g.mk.length; }).length, n = ((X.d || {}).marker || []).length; if (!a.length) return lama;
  const st = ada === a.length || pola ? "su" : ada ? "ja" : "be", ket = ada === a.length || a.length === 1 ? (n ? '<b>' + pdN_(n) + '</b> marker' : lanjut ? "tidak ada marker tercatat" : pola ? "pola selesai, belum ada marker" : "belum ada marker") : '<b>' + ada + '</b> dari ' + a.length + ' barang';
  const tutup = beres && !MK_S.lihat["langkah|" + po];   // sudah dipotong semua: tidak ditagih, cukup bisa dilihat
  return pdLangkah_(st, "Pola dan marker", ket, tutup ? '<button class="pd-taut" data-pd="mkLihat" data-v="' + pdE_("langkah|" + po) + '" type="button">' + (n ? "Lihat marker" : "Lihat barangnya") + pdIkon_("kanan", 16) + '</button>'
    : mkDaftar_(po, X.d, true, lanjut) + (beres ? '<div class="mk-kk">' + fpTaut_("Sembunyikan", "mkLihat", "langkah|" + po, "daftar marker") + '</div>' : !ada && !lanjut && !pola && pdBoleh_("pola") ? '<div class="mk-kk">' + fpTaut_("Catat tahap pola", "ke", "pola|" + po) + '</div>' : ""));
}

/* ---------- potong ulang yang tercatat, di langkah Potong ---------- */

function mkPanelKlien_(x) { return /panel/i.test(pdT_(x.jenisGelaran)); }
function mkUlangHtml_(po, mulai) {
  const X = mkX_(po), a = (X.d && X.d.potongUlang) || [], buka = !!MK_S.lihat["ulang|" + po], tampil = buka ? a : a.slice(0, 3), boleh = pdBoleh_("gelar");
  return tampil.map(function (x) {
    const kl = mkPanelKlien_(x), id = x.idGelaran, nama = [pdT_(x.style) || pdT_(x.artikel), pdT_(x.warna)].filter(Boolean).join(" ");
    return pdKb_((kl ? "Panel klien: " : "Potong ulang: ") + pdE_(x.komponen || "-"), [pdE_(nama), pdE_(x.jenisKain) + " " + mkRp_(x.kainTerpakai) + " " + pdE_(x.satuanKain || "m"), x.untukLine ? pdE_(pdLine_(x.untukLine)) : "", x.tanggal ? pdTgl_(x.tanggal) : "", pdE_(x.alasan)].filter(Boolean).join(", "),
      '<span class="mk-akh">' + (kl ? '<a class="fp-tt" href="/p/cetak.html?jenis=sjpotongan&amp;id=' + encodeURIComponent(id) + '" rel="noopener" target="_blank">Surat jalan</a>' : "") + (boleh ? fpTaut_("Batalkan", "mkUlangBatal", id + "|" + po, x.komponen) : "") + '</span>');
  }).join("") + (a.length > 3 ? '<button class="mk-lg" data-pd="mkLihat" data-v="' + pdE_("ulang|" + po) + '" type="button">' + (buka ? "Ringkas" : "Lihat " + pdN_(a.length - 3) + " lainnya") + '</button>' : "") +
    (boleh && (mulai || a.length) ? '<div class="mk-kk">' + fpTaut_("Potong ulang atau panel klien", "mkUlang", po) + '</div>' : "");
}

/* ============================================================
 * 2. KARTU MARKER
 * ============================================================
 * m.g = [{ k, i, it, kain, nama }] pasangan barang dan kain yang bisa diisi; m.s[k] = isiannya: { kain, lebar, alw, panel, bb (baris kainnya terbuka),
 * ketik (lebarnya diketik orang), b: [kotak marker] }. Satu kotak marker = { id, kunci (ID Permintaan), p, n, c, buka, gb: [File], plt: [File] };
 * jumlah per size dan lapisnya di m.isi["<id>|<size>"] dan m.isi["<id>|#"], supaya memakai penangan ketikan angka bersama. */

let MK_NO = 0;
function mkBlok_() { return { id: "m" + (++MK_NO) + Math.random().toString(36).slice(2, 5), kunci: rjdKunciKirimBaru_(), p: "", n: "", c: "", buka: false, gb: [], plt: [] }; }
function mkGrup_(d) {
  const a = [];
  mkBarang_(d).filter(function (g) { return g.it; }).forEach(function (g) {
    const kain = [], tambah = function (n) { const t = pdT_(n); if (t && !kain.some(function (x) { return mkNorm_(x) === mkNorm_(t); })) kain.push(t); };
    (g.it.jenisKain || []).forEach(tambah); g.mk.forEach(function (x) { if (!x.warisan) tambah(x.jenisKain); });
    if (!kain.length) g.mk.forEach(function (x) { tambah(x.jenisKain); });   // kain order lama tidak menambah tab kalau order ini menyebut kainnya sendiri
    (kain.length ? kain : [""]).forEach(function (n) { a.push({ k: g.k + "|" + mkNorm_(n), kb: g.k, i: g.i, it: g.it, mk: g.mk, kain: n, nama: g.nama }); });
  });
  return a;
}
/** Lebarnya dari marker terakhir kain itu di order ini; kalau belum ada, dari order sebelumnya. Yang sudah diketik orang tidak disentuh. */
function mkIsianBaru_(g) {
  const c = g.mk.filter(function (x) { return mkNorm_(x.jenisKain) === mkNorm_(g.kain) && Number(x.lebarKain) > 0; }), a = c.filter(function (x) { return !x.warisan; }).pop() || c.pop();
  return { kb: g.kb, kain: g.kain, lebar: a ? mkKotak_(mkCm_(a.lebarKain)) : "", alw: "0", panel: "", bb: !a || !g.kain, ketik: false, b: [mkBlok_()] };
}
function mkG_(m) { return m.g[m.a] || m.g[0]; }
function mkI_(m, g) { const x = g || mkG_(m); return m.s[x.k] || (m.s[x.k] = mkIsianBaru_(x)); }
function mkSize_(m, g) {
  const a = (g.it.size && g.it.size.length ? g.it.size : (m.d && m.d.sizeTersedia) || []).slice();
  if (m.ubah) Object.keys(m.ubah.susunanSize || {}).forEach(function (s) { if (a.indexOf(s) === -1) a.push(s); });   // size yang sudah tidak ada di order tetap terlihat
  return a;
}
function mkQ_(m, b, s) { return fpAngka_(m, b.id + "|" + s); }
function mkL_(m, b) { return fpAngka_(m, b.id + "|#"); }
function mkIsi_(m, g, b) { const q = {}; mkSize_(m, g).forEach(function (s) { const n = mkQ_(m, b, s); if (n) q[s] = n; }); return q; }
function mkTerisi_(m, g, b) { return mkPcs_(mkIsi_(m, g, b)) > 0 || pdT_(b.p) !== "" || mkL_(m, b) > 0 || pdT_(b.n) !== "" && !m.ubah || pdT_(b.c) !== "" && !m.ubah || b.gb.length + b.plt.length > 0; }
/** [{ g, s, b }] semua kotak yang ada isinya, dari semua barang. */
function mkAntre_(m) { const a = []; m.g.forEach(function (g) { const s = m.s[g.k]; if (s) s.b.forEach(function (b) { if (m.ubah || mkTerisi_(m, g, b)) a.push({ g: g, s: s, b: b }); }); }); return a; }

/** Marker tersimpan yang menutup kebutuhan yang sama: barang, kain, dan panelnya sama. Tanpa nama kain = kain satu-satunya. */
function mkSejenis_(m, g, s) {
  const satu = m.g.filter(function (x) { return x.i === g.i; }).length < 2;
  return g.mk.filter(function (x) { return !(m.ubah && x.idMarker === m.ubah.idMarker) && mkNorm_(x.komponen) === mkNorm_(s.panel) && (mkNorm_(x.jenisKain) === mkNorm_(s.kain) || !pdT_(x.jenisKain) && satu); });
}
/** Pcs per size dari marker tersimpan ditambah yang sedang diketik; kec = kotak yang tidak ikut dihitung. */
function mkDapat_(m, g, s, size, kec) {
  return fpJumlah_(mkSejenis_(m, g, s), function (x) { return (Number((x.susunanSize || {})[size]) || 0) * mkLapis_(x); }) + fpJumlah_(s.b, function (b) { return b === kec ? 0 : mkQ_(m, b, size) * mkL_(m, b); });
}
function mkPesan_(g, size) { return Number((g.it.qtySize || {})[size]) || 0; }
/** Lapis terbanyak yang belum melebihi order di satu size pun. */
function mkPas_(m, g, s, b) {
  if (mkPerWarna_(g)) return mkPasWarna_(m, g, s, b);
  const a = mkSize_(m, g).filter(function (z) { return mkQ_(m, b, z); }).map(function (z) { return Math.floor((mkPesan_(g, z) - mkDapat_(m, g, s, z, b)) / mkQ_(m, b, z)); });
  const n = a.length ? Math.min.apply(null, a) : 0; return n > 0 ? Math.min(n, MK_LAPIS) : 0;
}
function mkKain_(m) { return fpJumlah_(mkAntre_(m), function (x) { const p = mkDes_(x.b.p); return p > 0 ? (p + (mkDes_(x.s.alw) || 0)) * mkL_(m, x.b) : 0; }); }   // tanpa panjang belum ada kain yang bisa disebut, juga bukan allowance-nya saja
/** id kotak -> nama markernya. Yang diketik dipakai apa adanya; sisanya "<Style> Rasio N", melanjutkan nomor terbesar di order ini. */
function mkNama_(m) {
  const pakai = {}, hasil = {}, ada = ((m.d && m.d.marker) || []).filter(function (x) { return !(m.ubah && x.idMarker === m.ubah.idMarker); }).map(function (x) { return mkNorm_(x.kodeMarker); }).concat((m.jadi || []).map(function (x) { return mkNorm_(x.nama); }));
  const tiap = function (f) { m.g.forEach(function (g, i) { const s = m.s[g.k]; if (s) s.b.forEach(function (b) { if (i === m.a || mkTerisi_(m, g, b)) f(g, b); }); }); };
  ada.forEach(function (n) { pakai[n] = true; });
  tiap(function (g, b) { if (pdT_(b.n)) { hasil[b.id] = pdT_(b.n); pakai[mkNorm_(b.n)] = true; } });
  tiap(function (g, b) {
    if (hasil[b.id]) return;
    const awal = mkNamaBarang_(g.it) + " Rasio ", k = mkNorm_(awal) + " "; let n = 1;
    Object.keys(pakai).forEach(function (x) { const t = x.indexOf(k) === 0 ? x.slice(k.length) : ""; if (/^\d+$/.test(t)) n = Math.max(n, Number(t) + 1); });
    hasil[b.id] = awal + n; pakai[k + n] = true;
  });
  return hasil;
}

/* ---------- angka yang berubah sambil mengetik ---------- */

function mkH_(kode, kls) { return '<span data-mk-h="' + pdE_(kode) + '"' + (kls ? ' class="' + kls + '"' : "") + '></span>'; }
function mkAngka_(m, kode, nama) {
  const a = kode.split("."), g = mkG_(m), s = mkI_(m), b = s.b.filter(function (x) { return x.id === a[1]; })[0], n = b ? mkPcs_(mkIsi_(m, g, b)) : 0;
  switch (a[0]) {
    case "nm": return pdE_(nama[a[1]]);
    case "P": { const p = mkDes_(b.p); return n ? pdN_(n) + ' pcs per lapis' + (p > 0 ? '<i>, </i><span>' + mkM_(p / n) + ' m per pcs</span>' : "") : "isi jumlah pola per size"; }
    case "H": { const t = n * mkL_(m, b); return t ? "= " + pdN_(t) + " pcs" : ""; }
    case "C": case "R": case "W": return mkPerWarna_(g) ? mkAngkaWarna_(m, g, s, a, b) : "";
    case "U": return (s.b.some(function (x) { return !(mkDes_(x.p) > 0); }) ? "Tinggal isi panjangnya." : "Panjangnya sudah terisi.") + (mkUtuh_(m, g, s) ? "" : " Rasio atau lapisnya sudah diubah" + (mkPerWarna_(g) ? ", jadi lapis per warna dibagi otomatis." : "."));
    case "I": { if (b.w && mkUtuh_(m, g, s)) return ""; const p = mkPas_(m, g, s, b); return p && p !== mkL_(m, b) ? fpTaut_("isi " + pdN_(p), "mkPas", b.id, "lapis " + nama[b.id]) : ""; }
    case "K": { const z = mkSize_(m, g)[a[1]], k = mkPesan_(g, z) - mkDapat_(m, g, s, z); return k > 0 ? '<em class="pd-kun">kurang ' + pdN_(k) + '</em>' : k < 0 ? '<em>lebih ' + pdN_(-k) + '</em>' : '<em class="mk-pas">pas</em>'; }
    case "L": { const l = mkDes_(s.lebar); return l > 0 && l < 10 ? "dibaca " + mkRp_(mkCm_(s.lebar)) + " cm" : ""; }
    case "G": { const x = m.g[a[1]], y = m.s[x.k], t = y ? y.b.filter(function (c) { return mkTerisi_(m, x, c); }).length : 0; return t ? " <i>" + t + "</i>" : ""; }
    case "N": { const t = mkAntre_(m).length; return m.ubah ? "Perbaikan" : t ? t + " marker" : "Belum diisi"; }
    case "T": { const t = mkKain_(m); return t ? "kain " + mkRp_(t, 1) + " m" : mkAntre_(m).some(function (x) { return mkL_(m, x.b); }) ? "panjang belum diisi" : "lapis belum diisi"; }
    case "S": { const t = mkAntre_(m).length; return m.sibuk ? pdE_(m.sibuk) : m.ubah ? "Simpan perbaikan" : t > 1 ? "Simpan " + t + " marker" : "Simpan"; }
  }
  return "";
}
function mkHitung_(m) {
  if (!m.d || !m.g.length || !document.querySelector("#pd-ml [data-mk-h]")) return;
  const nama = mkNama_(m); m.hw = null;
  document.querySelectorAll("#pd-ml [data-mk-h]").forEach(function (x) { const t = mkAngka_(m, x.getAttribute("data-mk-h"), nama); if (x.__mk !== t) { x.innerHTML = t; x.__mk = t; } });
  const bd = document.querySelector("#pd-ml .pd-ml-bd"); if (bd) bd.inert = !!m.sibuk;   // selagi mengirim isinya tidak bisa diubah: yang dikirim sudah disusun
  mkDrafSimpan_(m);
}

/* ---------- rupa ---------- */

function mkFl_(label, kunci, isi, o) {
  const x = o || {};
  return '<label class="pd-fl"><span>' + label + (x.ket || "") + '</span><input autocomplete="off" data-mk="' + pdE_(kunci) + '" id="mk-x-' + pdE_(kunci) + '"' + (x.des ? ' inputmode="decimal" maxlength="8"' : ' maxlength="' + (x.maks || 80) + '"') + (x.ph ? ' placeholder="' + pdE_(x.ph) + '"' : "") + ' type="text" value="' + pdE_(isi) + '"></label>';
}
/** Tombol pilih berkas. Berkasnya disimpan di keadaan kartu, jadi kartunya boleh digambar ulang. */
function mkPilihBerkas_(teks, v, gambar, sebut) {
  return '<label class="pd-btn pd-kc mk-fl">' + teks + '<input' + (gambar ? ' accept="image/*"' : "") + ' aria-label="' + pdE_(sebut) + '" data-mk-berkas="' + pdE_(v) + '" id="mk-f-' + pdE_(v) + '" multiple type="file"></label>';
}
function mkNamaBerkas_(a, v) { return a.length ? '<span class="mk-bks">' + pdE_(a.map(function (f) { return f.name; }).join(", ")) + ' ' + fpTaut_("Lepas", "mkLepas", v) + '</span>' : ""; }
function mkBlokHtml_(m, g, s, b) {
  const id = b.id, nama = m.nama[id], a = mkSize_(m, g), judul = m.ubah ? pdE_(pdT_(b.n) || m.ubah.kodeMarker) : mkH_("nm." + id);
  return '<div class="fp-wr mk-b" id="mk-b-' + id + '"><div class="fp-wrh"><div><b>' + judul + '</b>' + mkH_("P." + id, "mk-pl") + '</div><button aria-expanded="' + b.buka + '" aria-label="Nama, gambar, dan catatan ' + pdE_(nama) + '" class="mk-ttk" data-pd="mkLain" data-v="' + id + '" id="mk-t-' + id + '" type="button">' + pdIkon_("lain", 18, 3) + '</button></div>' +
    '<div class="mk-is">' + fpKisi_(id, a.map(function (z) { return { s: z }; }), m.isi, nama) +
    '<label class="mk-ag"><span>Panjang (m)</span><input aria-label="Panjang ' + pdE_(nama) + ' dalam meter" autocomplete="off" data-mk="' + id + '|p" enterkeyhint="next" id="mk-x-' + id + '|p" inputmode="decimal" maxlength="7" placeholder="0" type="text" value="' + pdE_(b.p) + '"></label>' +
    '<div class="mk-ag"><label><span>Lapis</span><input aria-label="Rencana lapis ' + pdE_(nama) + '" autocomplete="off" data-pd-qty="' + id + '|#" enterkeyhint="next" id="mk-l-' + id + '" inputmode="numeric" maxlength="4" placeholder="0" type="text" value="' + pdE_(m.isi[id + "|#"]) + '"></label><div>' + mkH_("H." + id) + mkH_("I." + id) + '</div></div>' + mkH_("W." + id, "mk-lw") + '</div>' +
    (b.buka ? '<div class="mk-lb"><div class="mk-dua">' + mkFl_("Nama marker", id + "|n", b.n, { ph: m.ubah ? "" : nama, maks: 80 }) + mkFl_("Catatan", id + "|c", b.c, { ph: "boleh kosong", maks: 300 }) + '</div><div class="mk-bk">' + mkPilihBerkas_("Gambar layout", id + "|gb", true, "Gambar layout " + nama) + mkPilihBerkas_("File .plt", id + "|plt", false, "File plt " + nama) +
      (!m.ubah && s.b.length > 1 ? '<span>' + fpTaut_("Hapus", "mkBuang", id, nama) + '</span>' : "") + '</div>' + mkNamaBerkas_(b.gb, id + "|gb") + mkNamaBerkas_(b.plt, id + "|plt") + '</div>' : b.gb.length + b.plt.length ? '<p class="mk-ad">' + (b.gb.length + b.plt.length) + ' berkas ikut disimpan</p>' : "") + '</div>';
}
function mkKainHtml_(m, g, s) {
  if (!s.bb) return '<div class="fp-wr"><div class="fp-brs"><span><b>' + pdE_(s.kain || "Kain belum diisi") + (mkDes_(s.lebar) > 0 ? ", lebar " + mkRp_(mkCm_(s.lebar)) + " cm" : ", lebar belum diisi") + '</b><small>allowance ' + mkRp_(mkDes_(s.alw) || 0, 3) + ' m, ' + pdE_(pdT_(s.panel) || "semua panel") + '</small></span>' + fpTaut_("Ubah", "mkKain", "", "kain, lebar, allowance, dan panel") + '</div></div>';
  return '<div class="fp-wr"><div class="mk-dua mk-kn">' + mkFl_("Jenis kain", "g|kain", s.kain, { ph: "mis. Katun", maks: 80 }) + mkFl_("Lebar kain (cm) ", "g|lebar", s.lebar, { des: true, ph: "mis. 150", ket: mkH_("L", "pd-kun") }) + mkFl_("Allowance per lapis (m)", "g|alw", s.alw, { des: true }) + mkFl_("Panel", "g|panel", s.panel, { ph: "semua panel", maks: 80 }) + '</div></div>';
}
/** Jumlah order per size, dan selisihnya dengan semua marker sejenis. */
function mkPapan_(m, g) {
  const a = mkSize_(m, g), n = a.length; if (!fpJumlah_(a, function (z) { return mkPesan_(g, z); })) return ""; if (mkPerWarna_(g)) return mkPapanWarna_(m, g);
  return '<div class="mk-pp' + (n > 6 ? " mk-pp2" : "") + '" style="--k:' + (n <= 6 ? n : 5) + ';--kl:' + (n <= 10 ? n : Math.ceil(n / 2)) + '">' + a.map(function (z, i) { return '<div><span>' + pdE_(z) + '</span><b>' + pdN_(mkPesan_(g, z)) + '</b>' + mkH_("K." + i) + '</div>'; }).join("") + '</div>';
}
/** Yang sudah tersimpan untuk barang dan kain ini. */
function mkSudah_(m, g, s) {
  const a = mkSejenis_(m, g, s); if (!a.length) return "";
  const tanpa = a.filter(function (x) { return !mkLapis_(x); }).length;
  return '<div class="fp-wr"><button aria-expanded="' + m.sdh + '" class="mk-sdh" data-pd="mkSdh" id="mk-sdh" type="button"><span>Sudah ada <b>' + a.length + '</b> marker' + (tanpa ? '<small>' + (tanpa === a.length ? "" : tanpa + " ") + "belum punya lapis di order ini, jadi belum dihitung" + '</small>' : "") + '</span>' + pdIkon_("bawah", 16) + '</button>' +
    (m.sdh ? a.map(function (x) { return mkBaris_(m.po, x); }).join("") : "") + '</div>';
}
function mkKartu_(m) {
  const g0 = { judul: m.ubah ? pdE_(m.ubah.kodeMarker || m.ubah.idMarker) : "Marker baru", siapa: mkSiapa_(m.po), bd: "pd-form", kls: "mk-md", kakiKls: "fp-kaki" }, isi = function (h, o) { return Object.assign(g0, { isi: h }, o || {}); };
  if (!m.d) return isi(m.galat ? pdUlangHtml_(m.galat, "mkUlangi", "") : spMuatHtml_("Memuat marker..."), { kakiKls: "" });
  const atas = m.galat ? pdUlangHtml_(m.galat, "mkUlangi", "") : "";
  if (!m.g.length) return isi(atas + pdKosong_("Order ini belum punya rincian barang", "Lengkapi warna dan size-nya lewat Edit PO, lalu buat markernya."), { kaki: pdTombol_("Tutup", "tutup", "") });
  if (!pdBoleh_("marker")) return isi(atas + fpLihatSaja_("pola") + '<div class="fp-wr mk-lht">' + mkDaftar_(m.po, m.d) + '</div>', { judul: "Marker", kaki: pdTombol_("Tutup", "tutup", "") });
  const g = mkG_(m), s = mkI_(m), nBrg = pdUnik_(m.g.map(function (x) { return x.kb; })).length, banyak = nBrg > 1, kain = m.g.length > nBrg;
  m.nama = mkNama_(m);
  return isi(atas + (m.pulih ? '<div class="pd-galat pd-pulih"><span><b>Melanjutkan isian yang tadi.</b> Ini belum tersimpan.' + (m.berkas ? " Gambar dan file-nya perlu dipilih lagi." : "") + '</span>' + pdTombol_("Kosongkan", "mkKosong", "", "pd-kc") + '</div>' : "") +
    (m.g.length > 1 && !m.ubah ? '<div aria-label="Barang dan kain" class="pd-seg pd-segl mk-tab" role="group">' + m.g.map(function (x, i) {
      return '<button aria-pressed="' + (x === g) + '" data-pd="mkPilih" data-v="' + i + '" id="mk-g-' + i + '" type="button">' + pdE_(banyak ? x.nama : x.kain) + mkH_("G." + i, "mk-cc") + '<small>' + (banyak && kain && x.kain ? pdE_(x.kain) : pdN_(mkPcs_(x.it.qtySize)) + " pcs") + '</small></button>';
    }).join("") + '</div>' : "") + (!mkSize_(m, g).length ? '<div class="fp-wr">' + pdKosong_("Size barang ini belum diisi", "Lengkapi size-nya lewat Edit PO, lalu buat markernya.") + '</div>' : mkKainHtml_(m, g, s) + (m.ubah ? "" : mkSudah_(m, g, s)) + mkSaranHtml_(m, g, s) + mkPapan_(m, g) + s.b.map(function (b) { return mkBlokHtml_(m, g, s, b); }).join("") +
    (m.ubah ? '<p class="pd-lun mk-kt">Kalau size, panjang, atau kainnya berubah, marker lama tidak hilang: hanya ditandai sudah diganti.</p>' : pdTombol_(pdIkon_("tambah", 16) + "Marker lagi", "mkTambah", "", "mk-pjg"))),
  { kakiKls: "fp-tot", kaki: '<div>' + mkH_("N", "mk-bsr") + mkH_("T") + '</div><button class="pd-btn pd-ut" data-pd="mkSimpan" type="button"' + (m.sibuk ? " disabled" : "") + '>' + mkH_("S") + '</button>' });
}

/* ---------- membuka, memuat, draf ---------- */

function mkKunciDraf_(po) { return "fp_draf_marker_" + po; }
function mkDrafSimpan_(m) {
  if (m.ubah) return;
  const a = mkAntre_(m), s = {}; a.forEach(function (x) { s[x.g.k] = Object.assign({}, x.s, { sr: null, pakai: null, b: x.s.b.map(function (b) { return Object.assign({}, b, { gb: [], plt: [] }); }) }); });
  try { if (a.length) sessionStorage.setItem(mkKunciDraf_(m.po), JSON.stringify({ t: Date.now(), s: s, isi: m.isi, k: mkG_(m).k, berkas: a.some(function (x) { return x.b.gb.length + x.b.plt.length; }) })); else sessionStorage.removeItem(mkKunciDraf_(m.po)); } catch (e) { /* mode privat: draf hanya di memori */ }
}
function mkDrafPulih_(m) {
  let d = null; try { d = JSON.parse(sessionStorage.getItem(mkKunciDraf_(m.po)) || "null"); } catch (e) { /* rusak = tidak ada */ }
  if (!d || !d.s || !d.isi || !d.t || Date.now() - d.t > SP_DRAFT_UMUR_MS) return;
  m.s = d.s; m.isi = d.isi; m.kAktif = d.k; m.berkas = !!d.berkas; m.pulih = m.kotor = true;
}
function mkM0_(po) { return { j: "marker", po: po, d: null, g: [], s: {}, a: 0, isi: {}, ubah: null, nama: {}, jadi: [], galat: "", sibuk: "", gantung: false, kotor: false, pulih: false, berkas: false, sdh: false }; }
/** Data tiba (atau sudah ada): daftar barang disusun lagi, isian yang diketik tetap menempel pada barangnya. */
function mkPasang_(m) {
  const kini = m.g.length ? mkG_(m).k : m.kAktif || "";
  m.d = mkData_(m.po) || m.d; m.galat = mkX_(m.po).galat; if (!m.d) return;
  m.g = mkGrup_(m.d);
  if (m.ubah) m.g = m.g.filter(function (g) { return g.k === m.kUbah; });
  // Kain yang diketik sendiri punya kelompok bernama sesudah marker pertamanya tersimpan: isian yang belum tersimpan pindah ke sana, tidak dibuang.
  Object.keys(m.s).forEach(function (k) {
    if (m.g.some(function (g) { return g.k === k; })) return;
    const s = m.s[k], g = m.g.filter(function (x) { return x.kb === s.kb && mkNorm_(x.kain) === mkNorm_(s.kain); })[0] || m.g.filter(function (x) { return x.kb === s.kb; })[0];
    delete m.s[k]; if (g && !m.s[g.k]) m.s[g.k] = s; else if (g) m.s[g.k].b = m.s[g.k].b.concat(s.b);
  });
  const i = m.g.map(function (g) { return g.k; }).indexOf(kini), j = m.mau === undefined ? -1 : m.g.map(function (g) { return g.i; }).indexOf(m.mau);
  m.a = j !== -1 && (!m.g[i] || m.g[i].i !== m.mau) ? j : Math.max(0, i); m.mau = undefined;
}
function mkTampil_(m) { mkPasang_(m); pdMlBuka_(m); mkMuat_(m.po); if (m.d) return; mkPasang_(m); pdMlGambar_(); }
/** v = "nomor barang|PO", atau PO saja. */
function mkBuka_(po, i) {
  const k = "marker|" + po, l = FP_DRAF[k];
  if (l && (l.sibuk || l.gantung)) { if (l.gantung) l.pesan = { t: FP_PUTUS_JARING, galat: true }; pdMlBuka_(l); return; }   // jawabannya belum pasti: kotak yang sama, ID Permintaan yang sama
  let m = l && l.kotor ? l : null;
  if (m) { m.pesan = null; m.pulih = mkAntre_(m).length > 0; m.jadi = []; m.berkas = false; } else { m = FP_DRAF[k] = mkM0_(po); mkDrafPulih_(m); }
  m.mau = i; mkTampil_(m);
}
function mkBetulkan_(po, id) {
  const k = "mkubah|" + id, l = FP_DRAF[k], x = mkCari_(po, id);
  if (l && (l.sibuk || l.gantung || l.kotor)) { l.pesan = l.gantung ? { t: FP_PUTUS_JARING, galat: true } : null; pdMlBuka_(l); return; }
  if (!x || x.warisan) return;
  const m = FP_DRAF[k] = mkM0_(po), b = mkBlok_(), kunci = mkKunci_(x);
  m.ubah = x; m.kUbah = kunci + "|" + mkNorm_(x.jenisKain);
  b.n = pdT_(x.kodeMarker); b.c = pdT_(x.catatan); b.p = mkKotak_(x.panjangMarker); b.buka = false;
  Object.keys(x.susunanSize || {}).forEach(function (s) { m.isi[b.id + "|" + s] = String(x.susunanSize[s]); });
  if (Number(x.rencanaLapis)) m.isi[b.id + "|#"] = String(x.rencanaLapis);
  m.s[m.kUbah] = { kb: kunci, kain: pdT_(x.jenisKain), lebar: mkKotak_(x.lebarKain), alw: mkKotak_(x.allowancePerLapis) || "0", panel: pdT_(x.komponen), bb: false, ketik: true, b: [b] };
  m.awal = mkSidik_(m, m.s[m.kUbah], b, Object.keys(x.susunanSize || {}));
  const d = mkData_(po); if (d && !mkGrup_(d).some(function (g) { return g.k === m.kUbah; })) { delete FP_DRAF[k]; pdKabarTetap_("Tidak bisa dibetulkan di sini", "Nama barang marker ini sudah tidak sama dengan yang ada di order. Buat marker baru untuk barang yang sekarang, lalu batalkan yang ini."); return; }
  mkTampil_(m);
}
/** Yang berat mengubah hitungan kain gelaran -> revisi. Yang ringan diisi di tempat. */
function mkSidik_(m, s, b, size) {
  const q = {}; size.slice().sort().forEach(function (z) { const n = mkQ_(m, b, z); if (n) q[z] = n; });
  return { berat: JSON.stringify([q, mkDes_(b.p), mkCm_(s.lebar) || 0, mkDes_(s.alw) || 0, pdT_(s.kain), pdT_(s.panel)]), nama: pdT_(b.n), lapis: mkL_(m, b), catatan: pdT_(b.c) };
}

/* ---------- mengisi ---------- */

function mkAktif_() { const m = PD_ML; return m && m.j === "marker" && m.d && !m.sibuk && pdBoleh_("marker") ? m : null; }
function mkDi_(m, id) { let h = null; m.g.forEach(function (g) { const s = m.s[g.k]; if (s) s.b.forEach(function (b) { if (b.id === id) h = b; }); }); return h; }
/** Satu ketukan yang mengubah kartu; f mengembalikan id kotak yang mendapat kursor. lihat = tidak mengubah isian. */
function mkUbah_(f, lihat) { return function (v) { const m = mkAktif_(); if (!m) return; m.pesan = null; if (!lihat) m.kotor = true; fpGambar_(f(m, v)); }; }
/** Berkas yang baru dipilih. Yang terlalu besar ditolak saat dipilih, bukan sesudah menunggu menyimpan. */
function mkSaring_(daftar) {
  const a = Array.from(daftar || []), besar = a.filter(function (f) { return f.size > MK_BERKAS; });
  return { a: a.filter(function (f) { return f.size <= MK_BERKAS; }), t: besar.length ? besar.map(function (f) { return f.name; }).join(", ") + " lebih dari 8 MB, jadi tidak ikut. Perkecil dulu." : "" };
}

/** -> { t, id, g } | null */
function mkSalah_(m) {
  const a = mkAntre_(m), nama = mkNama_(m), ada = ((m.d && m.d.marker) || []).filter(function (x) { return !(m.ubah && x.idMarker === m.ubah.idMarker); }).map(function (x) { return mkNorm_(x.kodeMarker); }).concat((m.jadi || []).map(function (x) { return mkNorm_(x.nama); }));
  if (!a.length) return { t: "Belum ada marker yang diisi.", id: "fp-k-" + mkI_(m).b[0].id + "-0", g: mkG_(m) };
  for (let i = 0; i < a.length; i++) {
    const x = a[i], n = nama[x.b.id] || pdT_(m.ubah && m.ubah.kodeMarker), l = mkCm_(x.s.lebar), w = mkDes_(x.s.alw), p = mkDes_(x.b.p), lp = mkL_(m, x.b), r = function (t, id, bb) { if (bb) x.s.bb = true; return { t: t, id: id, g: x.g }; };
    if (!pdT_(x.s.kain)) return r("Isi dulu jenis kainnya.", "mk-x-g|kain", true);
    if (isNaN(l) || l > MK_LEBAR) return r("Lebar kain " + pdT_(x.s.lebar) + (isNaN(l) ? " tidak terbaca. Pakai koma sekali saja, mis. 1,5." : " cm tidak wajar, paling lebar " + MK_LEBAR + " cm."), "mk-x-g|lebar", true);
    if (isNaN(w) || w > MK_ALLOW) return r("Allowance " + pdT_(x.s.alw) + (isNaN(w) ? " tidak terbaca." : " m tidak wajar, paling banyak 0,5 m per lapis."), "mk-x-g|alw", true);
    if (!mkPcs_(mkIsi_(m, x.g, x.b))) return r(n + ": isi dulu jumlah pola per size.", "fp-k-" + x.b.id + "-0");
    if (!(p > 0)) return r(n + ": " + (isNaN(p) ? "panjang " + pdT_(x.b.p) + " tidak terbaca. Pakai koma sekali saja, mis. 6,98." : "panjangnya belum diisi."), "mk-x-" + x.b.id + "|p");
    if (p > MK_PANJANG) return r(n + ": panjang " + mkRp_(p) + " m tidak wajar, paling panjang " + MK_PANJANG + " m. Periksa komanya.", "mk-x-" + x.b.id + "|p");
    if (lp > MK_LAPIS) return r(n + ": " + pdN_(lp) + " lapis tidak wajar, paling banyak " + pdN_(MK_LAPIS) + ".", "mk-l-" + x.b.id);
    if (!x.b.ragu && ada.indexOf(mkNorm_(n)) !== -1 || a.some(function (y) { return y !== x && mkNorm_(nama[y.b.id]) === mkNorm_(n); })) { x.b.buka = true; return r("Nama " + n + " sudah dipakai di order ini.", "mk-x-" + x.b.id + "|n"); }
  }
  return null;
}
function mkTolak_(m, x) { if (x.g) m.a = Math.max(0, m.g.indexOf(x.g)); m.pesan = { t: x.t, galat: true }; fpGambar_(x.id); }

/* ---------- menyimpan ---------- */

/** Berkas -> base64 di saat dikirim, satu marker pada satu waktu: sepuluh lampiran sekaligus menghabiskan memori HP. */
function mkBaca_(gb, plt) { return Promise.all([ofBacaBanyakFileSebagaiBase64_(gb), ofBacaBanyakFileSebagaiBase64_(plt)]); }
function mkMuatan_(m, x) {
  const it = x.g.it, u = m.ubah, w = mkUtuh_(m, x.g, x.s) && x.b.w ? x.b.w.l : null;
  return Object.assign({ idPermintaan: x.b.kunci, idPurchaseOrder: m.po, brand: it.brand, artikel: it.artikel, style: it.style, kodeMarker: pdT_(x.b.n), jenisKain: pdT_(x.s.kain), komponen: pdT_(x.s.panel), lebarKain: mkCm_(x.s.lebar) || "",
    panjangMarker: mkDes_(x.b.p), allowancePerLapis: mkDes_(x.s.alw) || 0, satuanPanjang: "m", susunanSize: mkIsi_(m, x.g, x.b), rencanaLapis: mkL_(m, x.b) || "", catatan: pdT_(x.b.c), status: "Final" },
    u ? { idMarkerAsal: u.idMarker, urlLayout: u.urlLayout || "", urlFileMarker: u.urlFileMarker || "", status: u.status || "Final" } : w ? { rencanaWarna: w } : {});
}
function mkSimpan_() {
  const m = mkAktif_(); if (!m) return;
  if (m.ubah) { const b = mkI_(m).b[0]; if (!pdT_(b.n)) b.n = pdT_(m.ubah.kodeMarker); }   // nama yang dikosongkan = nama lamanya, bukan marker tanpa nama
  const x = mkSalah_(m); if (x) return mkTolak_(m, x);
  const a = mkAntre_(m);
  let aksi = "simpanMarker", isi = null;
  if (m.ubah) {
    const b = a[0].b, kini = mkSidik_(m, a[0].s, b, mkSize_(m, a[0].g)), berkas = b.gb.length + b.plt.length;
    if (kini.berat === m.awal.berat) {
      if (kini.nama === m.awal.nama && kini.lapis === m.awal.lapis && kini.catatan === m.awal.catatan && !berkas) return mkTolak_(m, { t: "Belum ada yang diubah." });
      aksi = "lengkapiMarker"; isi = { idPermintaan: b.kunci, idMarker: m.ubah.idMarker };
      if (kini.nama !== m.awal.nama) isi.kodeMarker = kini.nama;
      if (kini.lapis !== m.awal.lapis) isi.rencanaLapis = kini.lapis || "";
      if (kini.catatan !== m.awal.catatan) isi.catatan = kini.catatan;
    }
  }
  if (!pdSesi_()) return;
  if (!m.ubah) { const nama = mkNama_(m); a.forEach(function (y) { y.b.n = nama[y.b.id]; }); }   // namanya dikunci sekarang: kiriman ulang harus membawa nama yang sama
  a.forEach(function (y) { y.isi = isi || mkMuatan_(m, y); });
  mkKirim_(m, aksi, a, 0);
}
function mkKirim_(m, aksi, a, i) {
  if (i >= a.length) return mkBeres_(m);
  const x = a[i]; m.sibuk = a.length > 1 ? "Menyimpan " + (i + 1) + " dari " + a.length + "..." : "Menyimpan...";
  m.pesan = null; if (PD_ML === m) { pdMlPesan_(""); pdMlGambar_(); }
  mkBaca_(x.b.gb, x.b.plt).then(function (f) {
    const isi = Object.assign({}, x.isi); if (f[0].length) isi.fileLayout = f[0]; if (f[1].length) isi.fileMarker = f[1];
    return pdKirim_(aksi, isi);
  }, function (e) { return { teks: (e && e.message) || "Berkasnya tidak terbaca." }; }).then(function (r) {
    if (r.h) {
      m.gantung = false; m.jadi.push({ nama: x.b.n, beda: r.h.beda || [], gagal: Number(r.h.lampiranGagal) || 0 });
      if (!m.ubah) { x.s.b.splice(x.s.b.indexOf(x.b), 1); Object.keys(m.isi).forEach(function (k) { if (k.indexOf(x.b.id + "|") === 0) delete m.isi[k]; }); if (!x.s.b.length) x.s.b.push(mkBlok_()); x.s.pakai = x.s.sr = null; }   // sebagian saran sudah tersimpan: tidak ada lagi yang bisa diurungkan utuh
      mkX_(m.po).basi = true; return mkKirim_(m, aksi, a, i + 1);
    }
    const n = m.jadi.length; m.sibuk = ""; m.gantung = !!r.putus; if (r.putus) x.b.ragu = true;   // mungkin sudah tersimpan: namanya tidak ditolak karena bertemu dirinya sendiri
    if (n) mkTersimpan_(m.po);
    pdMlGagal_(m, n ? n + " marker tersimpan, sisanya belum" : m.ubah ? "Perbaikan belum tersimpan" : "Marker belum tersimpan",
      (n ? n + " marker sudah tersimpan. " : "") + (a.length > 1 || n ? pdT_(x.b.n) + " belum: " : "") + (r.putus ? FP_PUTUS_JARING : pdT_(r.teks).replace(/ -- /g, ", ")));
  });
}
function mkTersimpan_(po) {
  mkX_(po).basi = true; spSesudahTulis_("marker"); pdSesudah_([]);
  if (!(window.SP_TAB === "pdorder" && PD_S.order === po)) mkMuat_(po, true);   // di rincian order, pdSesudah_ sudah memuatnya
  if (window.SP_TAB === "gelar" && window.SP_PO_AKTIF === po) spMuatGelaran();
}
function mkBeres_(m) {
  const a = m.jadi, k = m.ubah ? "mkubah|" + m.ubah.idMarker : "marker|" + m.po, beda = a.filter(function (x) { return x.beda.length; }), gagal = a.filter(function (x) { return x.gagal; });
  m.sibuk = ""; m.kotor = false; delete FP_DRAF[k]; if (!m.ubah) { try { sessionStorage.removeItem(mkKunciDraf_(m.po)); } catch (e) { /* mode privat */ } }
  if (PD_ML === m) pdMlTutup_();
  mkTersimpan_(m.po);
  const teks = m.ubah ? a[0].nama + " sudah dibetulkan." : a.length === 1 ? a[0].nama + " tersimpan, siap dipakai di Cutting per roll." : a.length + " marker tersimpan, siap dipakai di Cutting per roll.";
  if (!beda.length && !gagal.length) return pdKabar_(teks);
  pdKabarTetap_(gagal.length ? "Tersimpan, tapi ada berkas yang gagal" : "Yang tersimpan kiriman pertama", teks, beda.map(function (x) { return { n: x.nama, k: "Perubahan " + x.beda.join(", ") + " sesudah kiriman pertama tidak ikut. Buka markernya, lalu betulkan." }; })
    .concat(gagal.map(function (x) { return { n: x.nama, k: x.gagal + " berkas gagal diunggah. Buka markernya, lalu tambahkan lagi." }; })));
}

/* ============================================================
 * 3. RINCIAN SATU MARKER
 * ============================================================ */

function mkRinci_(v) { const i = v.indexOf("|"), m = PD_ML; if (m && m.sibuk) return; pdMlBuka_({ j: "mkrinci", id: v.slice(0, i), po: v.slice(i + 1), dari: m && m.j === "marker" ? m : null, sibuk: "", tunda: null }); }
function mkFoto_(x) { return mkUrl_(x.urlLayout).map(function (u, i) { return { url: u, nama: "Gambar layout " + pdT_(x.kodeMarker), pendek: "Foto " + (i + 1) }; }); }
function mkRinciKartu_(m) {
  const x = mkCari_(m.po, m.id), X = mkX_(m.po), g = { judul: x ? pdE_(x.kodeMarker || x.idMarker) : "Marker", siapa: mkSiapa_(m.po), bd: "pd-form", kls: "mk-md2", kakiKls: "fp-kaki" }, balik = m.dari ? pdTombol_("Kembali", "balik", "") : "";
  if (!x) return Object.assign(g, { isi: !X.d || X.jalan ? spMuatHtml_("Memuat marker...") : pdKosong_("Marker ini sudah tidak berlaku", "Sudah dibetulkan atau dibatalkan. Yang terbaru ada di daftar."), kaki: balik || pdTombol_("Tutup", "tutup", "") });
  const boleh = pdBoleh_("marker") && !x.warisan, foto = mkFoto_(x), plt = mkUrl_(x.urlFileMarker), dipakai = Number(x.dipakaiGelaran) || 0, r = Number(x.rencanaLapis) || 0, gl = Number(x.lapisDigelar) || 0, sz = fpUkuranUrut_(Object.keys(x.susunanSize || {})), n = sz.length, lm = x.namaSebelum || [];
  const W = mkWarnaRinci_(m, x);
  const brk = function (judul, isi, kosong, v, gambar) { return '<div class="fp-brs"><span><b>' + judul + '</b>' + (isi || '<small>' + kosong + '</small>') + '</span>' + (boleh && !m.sibuk ? mkPilihBerkas_("Tambah", "r|" + v, gambar, "Tambah " + judul) : "") + '</div>'; };
  return Object.assign(g, { isi: '<div class="fp-sel3"><div>Per lapis<b>' + pdN_(mkPcs_(x.susunanSize)) + ' pcs</b></div><div>Panjang<b>' + mkM_(x.panjangMarker) + ' m</b></div><div>Lebar kain<b>' + (Number(x.lebarKain) ? mkRp_(mkCm_(x.lebarKain)) + ' cm' : '-') + '</b></div></div>' +
      '<div class="mk-pp mk-pp2" style="--k:' + (n <= 6 ? Math.max(n, 1) : 5) + ';--kl:' + Math.max(1, Math.min(n, 10)) + '">' + sz.map(function (s) { return '<div><span>' + pdE_(s) + '</span><b' + (Number(x.susunanSize[s]) ? '' : ' class="mk-nl"') + '>' + pdN_(x.susunanSize[s]) + '</b></div>'; }).join("") + '</div>' +
      '<div class="fp-wr"><div class="fp-brs"><span><b>Nama</b><small>' + pdE_(x.kodeMarker || "belum ada") + (lm.length ? ", dulu " + pdE_(lm[lm.length - 1]) : "") + '</small></span>' + (boleh && !m.sibuk ? '<button aria-label="Ganti nama marker" class="pd-btn pd-kc" data-pd="mkNama" data-v="' + pdE_(x.idMarker + "|" + m.po) + '" id="mk-nm" type="button">Ganti</button>' : "") + '</div>' +
      '<div class="fp-brs"><span><b>' + (r ? "Rencana " + pdN_(r) + " lapis" : gl ? pdN_(gl) + " lapis sudah digelar" : "Lapis belum direncanakan") + '</b><small>' + (r ? (gl ? pdN_(gl) + " lapis sudah digelar, " : "") + pdN_(r * mkPcs_(x.susunanSize)) + " pcs kalau digelar semua" : gl ? pdN_(gl * mkPcs_(x.susunanSize)) + " pcs" : "Diisi lewat Betulkan.") + '</small>' + W[0] + '</span>' + W[1] + '</div>' +
      '<div class="fp-brs"><span><b>' + pdE_([pdT_(x.jenisKain), pdT_(x.komponen) || "semua panel"].filter(Boolean).join(", ")) + '</b><small>allowance ' + mkRp_(x.allowancePerLapis, 3) + ' m per lapis' + (x.catatan ? ", catatan: " + pdE_(x.catatan) : "") + '</small></span></div></div>' +
      '<div class="fp-wr">' + brk("Gambar layout", foto.length ? '<span class="fp-fts mk-fts">' + foto.map(function (f, i) { const id = rjdDriveFileId_(f.url); return id ? '<button class="fp-ft" data-pd="mkFoto" data-v="' + i + '" type="button"><img alt="' + pdE_(f.nama) + '" loading="lazy" onerror="this.parentNode.classList.add(\'fp-ft-g\')" src="https://drive.google.com/thumbnail?id=' + pdE_(id) + '&amp;sz=w200"><span>' + f.pendek + '</span></button>' : '<a class="fp-ft fp-ft-g"' + rjdHrefAman_(f.url) + ' rel="noopener" target="_blank"><span>' + f.pendek + '</span></a>'; }).join("") + '</span>' : "", "belum ada", "gb", true) +
      brk("File .plt", plt.length ? '<small class="mk-plt">' + plt.map(function (u, i) { return '<a class="fp-tt"' + rjdHrefAman_(u) + ' rel="noopener" target="_blank">File ' + (i + 1) + '</a>'; }).join(" ") + '</small>' : "", "belum ada", "plt", false) + '</div>' +
      '<p class="pd-lun mk-kt">' + (x.warisan ? 'Dari order ' + pdE_(x.poAsal) + '. Bisa langsung dipakai di Cutting; untuk mengubahnya, buka order itu atau buat marker baru.' : dipakai ? 'Sudah dipakai ' + pdN_(dipakai) + ' gelaran, jadi tidak bisa dibatalkan.' : 'Belum dipakai menggelar.') + (!pdBoleh_("marker") ? " Diisi bagian pola." : "") + '</p>',
    kaki: m.sibuk ? '<button class="pd-btn" disabled type="button">' + pdE_(m.sibuk) + '</button>' : m.tunda ? pdTombol_("Tidak jadi", "mkBerkasUrung", "") + pdTombol_("Unggah sekali lagi", "mkBerkasLagi", "", "pd-ut") : balik + (boleh ? (balik ? "" : fpBtn_("Batalkan", "mkBatal", x.idMarker + "|" + m.po, "", dipakai > 0)) + pdTombol_("Betulkan", "mkBetul", x.idMarker + "|" + m.po, "pd-ut") : balik ? "" : pdTombol_("Tutup", "tutup", "")) });
}
/** Lampiran ditambahkan langsung dari rinciannya. Kiriman yang jawabannya hilang diulang dengan ID Permintaan yang sama: tidak terunggah dua kali. */
function mkBerkas_(m, jenis, daftar) {
  const s = mkSaring_(daftar); if (!s.a.length) { if (s.t) { pdMlGambar_(); pdMlPesan_(s.t, true); } return; }
  m.tunda = { jenis: jenis, a: s.a, kunci: rjdKunciKirimBaru_(), t: s.t }; mkBerkasKirim_(m);
}
function mkBerkasKirim_(m) {
  const t = m.tunda; if (!t || m.sibuk || !pdBoleh_("marker") || !pdSesi_()) return;
  m.sibuk = "Mengunggah " + t.a.length + " berkas..."; m.pesan = null; pdMlGambar_(); pdMlPesan_("");
  mkBaca_(t.jenis === "gb" ? t.a : [], t.jenis === "plt" ? t.a : []).then(function (f) {
    const p = { idPermintaan: t.kunci, idMarker: m.id }; if (f[0].length) p.fileLayout = f[0]; if (f[1].length) p.fileMarker = f[1]; return pdKirim_("lengkapiMarker", p);
  }, function (e) { return { teks: (e && e.message) || "Berkasnya tidak terbaca." }; }).then(function (r) {
    m.sibuk = "";
    if (!r.h) { if (!r.putus) m.tunda = null; return pdMlGagal_(m, "Berkas belum tersimpan", r.putus ? "Jawaban server tidak sampai, jadi belum pasti terunggah. Unggah sekali lagi: tidak akan tersimpan dua kali." : pdT_(r.teks).replace(/ -- /g, ", ")); }
    const gagal = Number(r.h.lampiranGagal) || 0; m.tunda = null; mkTersimpan_(m.po); if (PD_ML === m) pdMlGambar_();
    if (gagal) return pdMlGagal_(m, "Ada berkas yang gagal", gagal + " berkas gagal diunggah ke Drive. Coba tambahkan lagi.");
    if (t.t && PD_ML === m) pdMlPesan_(t.t, true); pdKabar_(t.a.length + " berkas tersimpan.");
  });
}
/** Nama saja, di tempat: gelaran menunjuk ID marker. Tanpa ID Permintaan: dikirim dua kali hasilnya sama, jadi sesudah jawaban hilang nama lain pun boleh dicoba. */
function mkNamaGanti_(v) {
  const i = v.indexOf("|"), id = v.slice(0, i), po = v.slice(i + 1), x = mkCari_(po, id); if (!x || x.warisan || !pdBoleh_("marker") || PD_ML && PD_ML.sibuk || !pdSesi_()) return;
  const lama = pdT_(x.kodeMarker), n = Number(x.dipakaiGelaran) || 0;
  rjdKartu_({ id: "mk-nama", judul: "Ganti nama marker", siapa: "<b>" + pdE_(lama || id) + "</b>", ket: "Pakai nama yang singkat. " + (n ? pdN_(n) + " gelaran yang sudah tercatat tidak berubah, hanya" : "Hanya") + " namanya yang berganti di Cutting dan laporan cetak.",
    isian: [{ nama: "nama", label: "Nama baru", awal: lama, maks: 80, petunjuk: "mis. Tunik Rasio 1" }], tombol: "Simpan nama", utama: true, diLuar: function (t) { if (t) pdKabarTetap_("Nama marker belum diganti", t); },
    periksa: function (o) {
      if (o.nama === lama) return "Namanya masih sama.";
      return ((mkData_(po) || {}).marker || []).some(function (y) { return y.idMarker !== id && mkNorm_(y.kodeMarker) === mkNorm_(o.nama); }) ? "Nama " + o.nama + " sudah dipakai di order ini. Pakai nama lain." : "";
    },
    kirim: function (o) {
      return pdKirim_("lengkapiMarker", { idMarker: id, kodeMarker: o.nama }).then(function (r) {
        if (!r.h) { if (r.putus) mkMuat_(po, true); return r.putus ? "Jawaban server tidak sampai, jadi belum pasti tersimpan. Simpan sekali lagi: hasilnya tetap sama." : pdT_(r.teks).replace(/ -- /g, ", "); }
        mkTersimpan_(po); pdKabar_("Nama markernya sekarang " + o.nama + "."); return true;
      });
    } });
}
function mkBatal_(v) {
  const i = v.indexOf("|"), id = v.slice(0, i), po = v.slice(i + 1), x = mkCari_(po, id); if (!x || x.warisan || Number(x.dipakaiGelaran) || !pdBoleh_("marker") || PD_ML && PD_ML.sibuk || !pdSesi_()) return;
  rjdKartu_({ id: "mk-batal", judul: "Batalkan marker", siapa: "<b>" + pdE_(x.kodeMarker || id) + "</b>", ket: "Marker ini tidak bisa lagi dipakai menggelar. Barisnya tidak dihapus, hanya ditandai batal.", tombol: "Batalkan marker", bahaya: true, diLuar: function (t) { if (t) pdKabarTetap_("Belum dibatalkan", t); },
    kirim: function () {
      return pdKirim_("batalkanMarker", { idMarker: id }).then(function (r) {
        if (!r.h) { mkMuat_(po, true); return r.putus ? "Jawaban server tidak sampai, jadi belum pasti dibatalkan. Daftarnya sedang dimuat ulang: lihat di sana." : pdT_(r.teks).replace(/ -- /g, ", "); }
        if (PD_ML && PD_ML.j === "mkrinci" && PD_ML.id === id) pdMlTutup_();
        mkTersimpan_(po); pdKabar_(pdT_(x.kodeMarker || id) + " dibatalkan."); return true;
      });
    } });
}

/* ============================================================
 * 3b. LAPIS PER WARNA (26 Des 2026)
 * ============================================================
 * Rencana lapis satu marker berlaku untuk semua warna; bagiannya per warna dihitung simpro-gelar.js dan dipakai kartu "Rencana gelar" di Cutting. Di sini
 * bagian itu dilihat dan, kalau perlu, diatur sendiri. Satu kartu per barang dan kain, bukan per marker: menggeser satu marker mengubah hasil semua ukuran.
 * Yang disimpan hanya pembagian yang diatur orang; "Hitung otomatis lagi" mengosongkannya. */

/** Kelompok marker yang lapisnya bisa dibagi: warnanya lebih dari satu, dan ada marker yang punya rencana. */
function mkWarnaKel_(d, it) {
  if (typeof grKelompok_ !== "function" || !it || !it.qtyWarna || (it.warna || []).length < 2) return [];
  return grKelompok_(d, it).filter(function (g) { return g.marker.some(function (x) { return Number(x.rencanaLapis) > 0; }); });
}
function mkWarnaTaut_(po, d, g) {
  return mkWarnaKel_(d, g.it).map(function (w, n, a) { return '<button class="mk-lg" data-pd="mkWarna" data-v="' + pdE_([g.i, n, po].join("|")) + '" type="button">Lapis per warna' + (a.length > 1 ? ", " + pdE_([w.kain, w.panel].filter(Boolean).join(", ")) : "") + '</button>'; }).join("");
}
/** Di rincian marker: [sudah berapa per warna, tautan ke kartunya]. Warna tunggal atau tanpa rencana tidak menambah apa pun. */
function mkWarnaRinci_(m, x) {
  const d = mkX_(m.po).d, a = (d && d.daftarItem) || [], i = a.findIndex(function (it) { return mkKunci_(it) === mkKunci_(x); }), K = Number(x.rencanaLapis) > 0 && i >= 0 ? mkWarnaKel_(d, a[i]) : [], n = K.findIndex(function (g) { return g.marker.indexOf(x) >= 0; });
  if (n < 0) return ["", ""]; const P = grPerWarna_(K[n].marker, a[i])[x.idMarker] || {};
  return ['<small class="mk-wrn">' + a[i].warna.map(function (w) { const s = grSudah_(x, w), r = P[w] || 0; return r || s ? '<i>' + pdE_(w) + ' ' + (s ? pdN_(s) + " dari " : "") + pdN_(r) + '</i>' : ""; }).filter(Boolean).join(", ") + '</small>', m.dari || m.sibuk ? "" : fpTaut_("Per warna", "mkWarna", [i, n, m.po].join("|"), "lapis marker ini")];
}
function mkWarnaData_(m) {
  const d = mkX_(m.po).d, it = ((d && d.daftarItem) || []).filter(function (x) { return mkKunci_(x) === m.kb; })[0], g = it ? mkWarnaKel_(d, it).filter(function (x) { return mkNorm_(x.kain) === mkNorm_(m.kain) && mkNorm_(x.panel) === mkNorm_(m.panel); })[0] : null;
  return g ? { it: it, g: g, w: it.warna, M: g.marker.filter(function (x) { return Number(x.rencanaLapis) > 0; }).sort(function (a, b) { return grPerLapis_(b) - grPerLapis_(a); }) } : null;
}
function mkWarnaKunci_(x, k) { return x.idMarker + "|" + k; }
/** Mengisi kotaknya dari pembagian yang berlaku; auto = tanpa memandang yang diatur orang. Yang sudah diketik tidak disentuh, kecuali diminta (auto). */
function mkWarnaIsi_(m, auto) {
  const D = mkWarnaData_(m); if (!D) return; const P = grPerWarna_(auto ? D.g.marker.map(function (x) { return Object.assign({}, x, { rencanaWarna: null }); }) : D.g.marker, D.it);
  D.M.forEach(function (x) { D.w.forEach(function (w, k) { const q = mkWarnaKunci_(x, k); if (auto || !m.kotor || m.isi[q] === undefined) m.isi[q] = String(P[x.idMarker][w] || 0); }); });
}
function mkWarnaJml_(m, D, x) { return fpJumlah_(D.w, function (w) { return fpAngka_(m, mkWarnaKunci_(x, D.w.indexOf(w))); }); }
function mkWarna_(v) {
  const p = pdT_(v).split("|"), po = p.slice(2).join("|"), d = mkX_(po).d, it = d && (d.daftarItem || [])[Number(p[0])], g = it && mkWarnaKel_(d, it)[Number(p[1])]; if (!g || PD_ML && PD_ML.sibuk) return;
  const m = { j: "mkwarna", po: po, kb: mkKunci_(it), kain: g.kain, panel: g.panel, isi: {}, auto: "", sibuk: "", kotor: false, pesan: null }; mkWarnaIsi_(m); pdMlBuka_(m); mkMuat_(po);
}
function mkWarnaKartu_(m) {
  const D = mkWarnaData_(m), boleh = pdBoleh_("marker"), g = { judul: "Lapis per warna", siapa: mkSiapa_(m.po), bd: "pd-form", kls: "mk-md2", kakiKls: "fp-kaki" };
  if (!D) return Object.assign(g, { isi: pdKosong_("Rencananya sudah berubah", "Tutup kartu ini, lalu buka lagi dari daftar marker."), kaki: pdTombol_("Tutup", "tutup", "") });
  return Object.assign(g, { siapa: g.siapa + ', ' + pdE_([mkNamaBarang_(D.it), D.g.kain, D.g.panel].filter(Boolean).join(", ")), isi: '<p class="pd-lun mk-kt" id="mk-w-ket"></p>' + D.M.map(function (x, i) {
      return '<div class="fp-wr"><div class="fp-wrh"><div><b>' + pdE_(x.kodeMarker || x.idMarker) + '</b><span class="mk-pl">' + mkSusun_(x.susunanSize) + '</span></div><span class="mk-wj" id="mk-w-' + i + '"></span></div><div class="mk-wg">' + D.w.map(function (w, k) {
        const s = grSudah_(x, w), q = mkWarnaKunci_(x, k), b = s ? '<small>sudah ' + pdN_(s) + '</small>' : D.w.some(function (y) { return grSudah_(x, y); }) ? "<small></small>" : "";   // baris kosong: kotaknya tetap sejajar
        return boleh ? '<label class="mk-ag"><span>' + pdE_(w) + '</span><input aria-label="' + pdE_("Lapis " + w + ", " + (x.kodeMarker || x.idMarker)) + '" autocomplete="off" data-pd-qty="' + pdE_(q) + '" enterkeyhint="next" id="mk-w-' + i + '-' + k + '" inputmode="numeric" maxlength="4" placeholder="0" type="text" value="' + pdE_(m.isi[q]) + '"' + (m.sibuk ? " disabled" : "") + '>' + b + '</label>' : '<div class="mk-ag"><span>' + pdE_(w) + '</span><b>' + pdN_(m.isi[q]) + '</b>' + b + '</div>';
      }).join("") + '</div></div>'; }).join("") +
      fpBlok_("Hasilnya per warna", "", D.w.map(function (w, k) { return '<div class="fp-brs"><span><b>' + pdE_(w) + '</b><small id="mk-wh-' + k + '"></small></span></div>'; }).join("")),
    kaki: boleh ? pdTombol_("Batal", "tutup", "") + pdTombolUtama_(m, "Simpan pembagian", "mkWarnaSimpan") : pdTombol_("Tutup", "tutup", "") });
}
function mkWarnaHitung_(m) {
  const D = mkWarnaData_(m), k = document.getElementById("mk-w-ket"); if (!D || !k) return; const tulis = function (id, t) { const e = document.getElementById(id); if (e) pdTulis_(e, t); }, boleh = pdBoleh_("marker") && !m.sibuk;
  D.M.forEach(function (x, i) { const r = Number(x.rencanaLapis), s = mkWarnaJml_(m, D, x) - r; tulis("mk-w-" + i, s ? '<span class="pd-kun">' + (s < 0 ? "kurang " : "lebih ") + pdN_(Math.abs(s)) + ' dari ' + pdN_(r) + '</span>' : pdN_(r) + ' lapis'); });
  const tanpa = D.g.marker.filter(function (x) { return !(Number(x.rencanaLapis) > 0); }).length;
  D.w.forEach(function (w, c) {
    const o = D.it.qtyWarna[w] || {}, jadi = {}, beda = {}; D.g.marker.forEach(function (x) { const l = Number(x.rencanaLapis) > 0 ? fpAngka_(m, mkWarnaKunci_(x, c)) : grSudah_(x, w); Object.keys(x.susunanSize || {}).forEach(function (z) { jadi[z] = (jadi[z] || 0) + (Number(x.susunanSize[z]) || 0) * l; }); });
    Object.keys(o).concat(Object.keys(jadi)).forEach(function (z) { const n = (jadi[z] || 0) - (Number(o[z]) || 0); if (n) beda[z] = n; });
    const t = grBedaTeks_(beda, fpUkuranUrut_(Object.keys(beda)));
    tulis("mk-wh-" + c, pdN_(mkPcs_(jadi)) + (t ? " pcs dari " + pdN_(mkPcs_(o)) + " pcs order: " + pdE_(t) : " pcs, pas dengan order"));
  });
  const atur = D.M.some(function (x) { return x.rencanaWarna; }), sendiri = m.auto ? m.auto !== JSON.stringify(m.isi) : atur || m.kotor;
  tulis("mk-w-ket", (sendiri ? "Pembagiannya diatur sendiri." + (boleh ? " " + fpTaut_("Hitung otomatis lagi", "mkWarnaAuto", "") : "") : m.auto && atur ? "Kembali dibagi otomatis menurut jumlah order tiap warna. Simpan supaya berlaku." : "Dibagi otomatis menurut jumlah order tiap warna." + (boleh ? " Ubah kalau kainnya perlu dibagi lain." : "")) + (tanpa ? " " + tanpa + " marker belum punya rencana lapis, jadi hasilnya belum lengkap." : ""));
}
function mkWarnaAuto_() { const m = PD_ML; if (!m || m.j !== "mkwarna" || m.sibuk || !pdBoleh_("marker")) return; mkWarnaIsi_(m, true); m.auto = JSON.stringify(m.isi); m.kotor = true; m.pesan = null; pdMlGambar_(); }
/** Semua marker di kelompok ini dikirim apa yang terlihat, satu per satu: sebagian dikunci dan sebagian dihitung akan menggeser yang dihitung setiap kali order berubah.
 *  Tanpa ID Permintaan: dikirim dua kali hasilnya sama. */
function mkWarnaSimpan_() {
  const m = PD_ML, D = m && m.j === "mkwarna" && !m.sibuk && pdBoleh_("marker") ? mkWarnaData_(m) : null; if (!D) return; const auto = m.auto && m.auto === JSON.stringify(m.isi);
  const i = D.M.findIndex(function (x) { return mkWarnaJml_(m, D, x) !== Number(x.rencanaLapis); });
  if (i >= 0) { const x = D.M[i]; pdMlPesan_(pdT_(x.kodeMarker || x.idMarker) + " berjumlah " + pdN_(mkWarnaJml_(m, D, x)) + " lapis, padahal rencananya " + pdN_(x.rencanaLapis) + ". Samakan dulu.", true); const f = document.getElementById("mk-w-" + i + "-0"); if (f) f.focus(); return; }
  const a = !m.kotor ? [] : D.M.map(function (x) {
    const o = {}; D.w.forEach(function (w, k) { const n = fpAngka_(m, mkWarnaKunci_(x, k)); if (n) o[w] = n; }); const lama = grAturan_(x, D.w);
    return auto ? (x.rencanaWarna ? { idMarker: x.idMarker, rencanaWarna: "" } : null) : lama && D.w.every(function (w) { return (lama[w] || 0) === (o[w] || 0); }) ? null : { idMarker: x.idMarker, rencanaWarna: o };
  }).filter(Boolean);
  if (!a.length) { pdMlTutup_(); return pdKabar_("Tidak ada yang berubah."); }
  if (!pdSesi_()) return; m.sibuk = "Menyimpan..."; m.pesan = null; pdMlGambar_(); pdMlPesan_("");
  const kirim = function (n) { return n >= a.length ? Promise.resolve(null) : pdKirim_("lengkapiMarker", a[n]).then(function (r) { return r.h ? kirim(n + 1) : { r: r, n: n }; }); };
  kirim(0).then(function (g) {
    m.sibuk = ""; if (g && !g.n && !g.r.putus) return pdMlGagal_(m, "Pembagian lapis belum tersimpan", pdT_(g.r.teks).replace(/ -- /g, ", "));
    if (!g) { m.kotor = false; if (PD_ML === m) pdMlTutup_(); mkTersimpan_(m.po); return pdKabar_(auto ? "Lapis per warna dihitung otomatis lagi." : "Lapis per warna tersimpan."); }
    mkTersimpan_(m.po); pdMlGagal_(m, "Pembagian lapis belum lengkap", (g.n ? pdN_(g.n) + " dari " + pdN_(a.length) + " marker tersimpan. " : "") + (g.r.putus ? "Jawaban server tidak sampai. Simpan sekali lagi, hasilnya tetap sama." : pdT_(g.r.teks).replace(/ -- /g, ", ")));
  });
}

/* ============================================================
 * 3c. PER WARNA DAN SARAN RASIO (28 Des 2026, "ya, bangun di form Marker yang asli")
 * ============================================================
 * Satu rasio berlaku untuk semua warna; yang berbeda hanya lapisnya per warna. Karena itu kurang dan lebih dilihat per warna: jumlah semua warna bisa tampak
 * pas padahal satu warna kurang dan warna lain lebih. Barang satu warna, atau yang jumlah per warnanya tidak lengkap, memakai papan jumlah yang lama.
 *
 * "Sarankan rasio" menghitung dari yang MASIH kurang: marker tersimpan sudah dikurangkan. Yang diisinya rasio dan lapis; panjang tetap diisi orang.
 * Lapis per warnanya ikut dikirim (rencanaWarna) dan hanya berlaku selama rasio dan lapis semua kotaknya belum diubah (b.w.t). Satu saja berubah = semuanya
 * dibagi otomatis lagi oleh simpro-gelar.js.
 * s.maks = pcs terbanyak per lapis; s.sr = saran yang sedang dibuka { h: null selama menghitung, k: kebutuhan yang dihitung };
 * s.pakai = isian sebelum saran dipakai { b, isi }, untuk Urungkan. Dua yang terakhir tidak ikut draf. */

const MK_SR_MAKS = [4, 6, 8, 10, 12], MK_SR_AWAL = 8;

/** Bisa dilihat per warna: warnanya lebih dari satu, dan jumlah per warnanya menjelaskan seluruh jumlah ordernya (baris order tanpa warna = tidak). */
function mkPerWarna_(g) {
  const it = g.it, W = it.warna || [], Q = it.qtyWarna; if (typeof grPerWarna_ !== "function" || !Q || W.length < 2) return false;
  return Object.keys(it.qtySize || {}).every(function (z) { return fpJumlah_(W, function (w) { return (Q[w] || {})[z]; }) === mkPesan_(g, z); });
}
function mkTanda_(m, g, b) { return JSON.stringify([mkIsi_(m, g, b), mkL_(m, b)]); }
/** Pembagian dari saran masih berlaku? Kotak yang sudah tersimpan keluar dari daftar tanpa menggugurkan sisanya. */
function mkUtuh_(m, g, s) { return !m.ubah && s.b.some(function (b) { return b.w; }) && s.b.every(function (b) { return b.w ? b.w.t === mkTanda_(m, g, b) : !mkPcs_(mkIsi_(m, g, b)) && !mkL_(m, b); }); }
/**
 * Lapis dan potongan per warna dari marker tersimpan ditambah yang sedang diisi. kec = kotak yang tidak ikut, true = semua kotak tidak ikut.
 * -> { P: { id: { warna: lapis } }, jadi: [{ size: pcs }] per warna }. Marker tersimpan memakai rencananya, atau yang sudah digelar kalau lebih banyak.
 */
function mkBagi_(m, g, s, kec) {
  const W = g.it.warna, utuh = mkUtuh_(m, g, s), jadi = W.map(function () { return {}; });
  const a = mkSejenis_(m, g, s).concat(kec === true ? [] : s.b.filter(function (b) { return b !== kec && mkL_(m, b); }).map(function (b) {
    return { idMarker: b.id, rencanaLapis: mkL_(m, b), rencanaWarna: m.ubah ? m.ubah.rencanaWarna : utuh && b.w ? b.w.l : null, susunanSize: mkIsi_(m, g, b) };
  }).filter(function (x) { return mkPcs_(x.susunanSize); })), P = grPerWarna_(a, g.it);
  a.forEach(function (x) {
    W.forEach(function (w, i) { const l = Math.max((P[x.idMarker] || {})[w] || 0, grSudah_(x, w)); if (l) Object.keys(x.susunanSize || {}).forEach(function (z) { jadi[i][z] = (jadi[i][z] || 0) + (Number(x.susunanSize[z]) || 0) * l; }); });
  });
  return { P: P, jadi: jadi };
}
/** Hitungan kartu yang tampil; mkHitung_ mengosongkannya setiap kali ada yang diketik. */
function mkHw_(m) { return m.hw || (m.hw = mkBagi_(m, mkG_(m), mkI_(m))); }
function mkPesanWarna_(g, w, z) { return Number((g.it.qtyWarna[w] || {})[z]) || 0; }
/** Lapis terbanyak yang belum melebihi order satu warna pun: yang muat di tiap warna, dijumlah. */
function mkPasWarna_(m, g, s, b) {
  const q = mkIsi_(m, g, b), Z = Object.keys(q), J = Z.length ? mkBagi_(m, g, s, b).jadi : [];
  return Math.min(MK_LAPIS, fpJumlah_(J, function (j) { const w = g.it.warna[J.indexOf(j)]; return Math.max(0, Math.min.apply(null, Z.map(function (z) { return Math.floor((mkPesanWarna_(g, w, z) - (j[z] || 0)) / q[z]); }))); }));
}
/** Yang masih perlu dipotong sesudah marker tersimpan: [{ size: pcs }] per warna. null = sudah cukup, atau tidak bisa dihitung per warna. */
function mkButuh_(m, g, s) {
  const W = g.it.warna || [], Z = mkSize_(m, g), per = mkPerWarna_(g); if (!per && W.length > 1) return null;
  const J = per ? mkBagi_(m, g, s, true).jadi : [], sisa = function (f) { const o = {}; Z.forEach(function (z) { o[z] = Math.max(0, f(z)); }); return o; };
  const a = per ? W.map(function (w, i) { return sisa(function (z) { return mkPesanWarna_(g, w, z) - (J[i][z] || 0); }); })
    : [sisa(function (z) { return mkPesan_(g, z) - fpJumlah_(mkSejenis_(m, g, s), function (x) { return (Number((x.susunanSize || {})[z]) || 0) * mkLapis_(x); }); })];
  return a.some(mkPcs_) ? a : null;
}

/* ---------- rupa ---------- */

/** Papan per warna: tiap warna satu baris, tiap size satu kolom. Lebih dari empat warna tidak menempel di atas: papannya sendiri sudah setinggi layar HP. */
function mkPapanWarna_(m, g) {
  const Z = mkSize_(m, g), W = g.it.warna, n = Z.length, besar = Z.some(function (z) { return mkPesan_(g, z) > 999; }), lebar = n > 6 || n > 4 && Z.some(function (z) { return pdT_(z).length > 4; });   // size "11-12" butuh kolom lebih lebar
  return '<div class="mk-pw' + (W.length < 5 ? " mk-pwt" : "") + (lebar ? " mk-pwl" : n > 4 ? " mk-pwm" : "") + (n > 8 || besar ? " mk-pws" : "") + '" style="--k:' + n + '"><div><b>Order</b>' + Z.map(function (z) { return '<span>' + pdE_(z) + '<b>' + pdN_(mkPesan_(g, z)) + '</b></span>'; }).join("") + '</div>' +
    W.map(function (w, i) { return '<div><b>' + pdE_(w) + '</b>' + Z.map(function (_, k) { return mkH_("C." + i + "." + k); }).join("") + '</div>'; }).join("") + '<p>' + mkH_("R") + '</p></div>';
}
function mkSelisihWarna_(m, g, i, z) { return (mkHw_(m).jadi[i][z] || 0) - mkPesanWarna_(g, g.it.warna[i], z); }
function mkAngkaWarna_(m, g, s, a, b) {
  const W = g.it.warna, Z = mkSize_(m, g);
  if (a[0] === "C") { const x = mkSelisihWarna_(m, g, a[1], Z[a[2]]); return x < 0 ? '<em class="pd-kun">&#8722;' + pdN_(-x) + '</em>' : x ? '<em>+' + pdN_(x) + '</em>' : mkPesanWarna_(g, W[a[1]], Z[a[2]]) ? '<em class="mk-pas">pas</em>' : ""; }
  if (a[0] === "R") {
    let kr = 0, lb = 0; W.forEach(function (_, i) { Z.forEach(function (z) { const x = mkSelisihWarna_(m, g, i, z); if (x < 0) kr -= x; else lb += x; }); });
    return !kr && !lb ? "Semua warna pas." : (kr ? "Masih kurang " + pdN_(kr) + " pcs" : "Tidak ada yang kurang") + (lb ? ", lebih " + pdN_(lb) + " pcs." : ".");
  }
  const P = mkHw_(m).P[b.id]; return P ? "Lapis per warna: " + W.filter(function (w) { return P[w]; }).map(function (w) { return '<b>' + pdE_(w) + ' ' + pdN_(P[w]) + '</b>'; }).join(", ") : "";
}
function mkSrLebih_(g, r) {
  const W = g.it.warna || []; if (!r.lebih) return W.length > 1 ? "pas di semua warna dan size" : "pas di semua size";
  return "lebih " + pdN_(r.lebih) + " pcs" + (r.rinci.length < 4 ? ": " + r.rinci.map(function (x) { return pdE_((W.length > 1 ? W[x[0]] + " " : "") + x[1]) + " " + pdN_(x[2]); }).join(", ") : "");
}
/** Tab lain barang ini yang kebutuhannya sama dan belum diisi: kain motif biasanya memakai rasio kain polosnya. */
function mkSrKembar_(m, g, s) {
  const k = JSON.stringify(mkButuh_(m, g, s)); return m.g.map(function (x, i) { return [x, i]; }).filter(function (y) { const x = y[0]; if (x === g || x.i !== g.i) return false; const t = mkI_(m, x); return !t.b.some(function (b) { return mkTerisi_(m, x, b); }) && JSON.stringify(mkButuh_(m, x, t)) === k; });
}
function mkSaranHtml_(m, g, s) {
  if (m.ubah || m.gantung) return ""; const butuh = mkButuh_(m, g, s), n = s.b.filter(function (b) { return mkTerisi_(m, g, b); }).length, kotak = function (isi) { return '<div class="fp-wr mk-sr" id="mk-sr">' + isi + '</div>'; };
  if (s.pakai && !s.sr) return kotak('<div class="fp-brs"><span><b>Diisi dari saran</b><small>' + mkH_("U") + '</small><span class="mk-srt">' + fpTaut_("Urungkan", "mkSrUrung", "", "saran rasio") + (butuh ? fpTaut_("Saran lain", "mkSaran", "") : "") +
    mkSrKembar_(m, g, s).map(function (y) { return fpTaut_("Isi juga " + pdE_(y[0].kain), "mkSrSalin", y[1]); }).join("") + '</span></span></div>');
  if (!butuh) return "";
  if (!s.sr) return kotak('<div class="fp-brs"><span><b>Rasio dari order</b><small>Dihitung supaya tiap ' + ((g.it.warna || []).length > 1 ? "warna" : "size") + ' cukup</small></span>' + pdTombol_("Sarankan rasio", "mkSaran", "", "pd-kc") + '</div>');
  const h = s.sr.h, Z = mkSize_(m, g);
  return kotak('<div class="fp-wrh"><b>Saran rasio</b>' + fpTaut_("Tutup", "mkSrTutup", "", "saran rasio") + '</div><div class="mk-srp"><span id="mk-sr-l">Paling banyak per lapis <i>(menurut panjang meja gelar)</i></span><div aria-labelledby="mk-sr-l" class="pd-seg" role="group">' +
      MK_SR_MAKS.map(function (p) { return '<button aria-pressed="' + (p === (s.maks || MK_SR_AWAL)) + '" data-pd="mkSrMaks" data-v="' + p + '" id="mk-sr-' + p + '" type="button">' + p + ' pcs</button>'; }).join("") + '</div></div>' +
    (!h ? '<p class="mk-srk" role="status">Menghitung...</p>' : h.map(function (r, i) {
      return '<div class="mk-srh"><div><b>' + r.m.length + ' marker</b>' + (r.saran && h.length > 1 ? '<i>disarankan</i>' : "") + '<small>' + pdN_(r.lapis) + ' lapis, ' + mkSrLebih_(g, r) + '</small></div>' + pdTombol_("Pakai", "mkSrPakai", i, "pd-kc" + (r.saran ? " pd-ut" : "")) +
        '<ul>' + r.m.map(function (x) { return '<li><span class="mk-sz">' + Z.filter(function (z) { return x.q[z]; }).map(function (z) { return '<u>' + pdE_(z) + ' ' + x.q[z] + '</u>'; }).join(" ") + '</span><span>' + pdN_(x.n) + ' lapis</span></li>'; }).join("") + '</ul></div>';
    }).join("") + (n ? '<p class="mk-srk mk-sra">Isian ' + n + ' marker yang sekarang akan diganti. Bisa diurungkan.</p>' : "")));
}

/* ---------- memakai ---------- */

/** Dihitung sepotong-sepotong: kartunya tetap bisa dipakai selama menunggu. Hitungan yang sudah diganti atau ditutup berhenti sendiri. */
function mkSrCari_(m) {
  const g = mkG_(m), s = mkI_(m), W = mkButuh_(m, g, s); if (!W) { s.sr = null; return; }
  const J = srPotongan_(W, mkSize_(m, g), s.maks || MK_SR_AWAL), sr = s.sr = { h: null, k: JSON.stringify(W) }; let i = 0;
  const lanjut = function () {
    if (s.sr !== sr) return; const t = performance.now(); while (i < J.kerja.length && performance.now() - t < 24) J.kerja[i++]();
    if (i < J.kerja.length) { setTimeout(lanjut, 0); return; }
    sr.h = J.hasil(); if (PD_ML === m && !m.sibuk && mkI_(m) === s) pdMlGambar_();
  };
  setTimeout(lanjut, 0);
}
function mkSrBuang_(m, a) { a.forEach(function (b) { Object.keys(m.isi).forEach(function (k) { if (k.indexOf(b.id + "|") === 0) delete m.isi[k]; }); }); }
/** a = [{ q: { size: pola }, n: lapis, l: { warna: lapis } | null }]. Yang diganti disimpan untuk Urungkan; saran yang belum disentuh tidak dianggap isian orang. */
function mkSrIsi_(m, g, s, a) {
  const murni = s.pakai && mkUtuh_(m, g, s) && s.b.every(function (b) { return !pdT_(b.p) && !pdT_(b.n) && !pdT_(b.c) && !b.gb.length && !b.plt.length; });
  if (!murni) { const isi = {}; s.b.forEach(function (b) { Object.keys(m.isi).forEach(function (k) { if (k.indexOf(b.id + "|") === 0) isi[k] = m.isi[k]; }); }); s.pakai = { b: s.b, isi: isi }; }
  mkSrBuang_(m, s.b); s.sr = null;
  s.b = a.map(function (x) { const b = mkBlok_(); Object.keys(x.q).forEach(function (z) { m.isi[b.id + "|" + z] = String(x.q[z]); }); m.isi[b.id + "|#"] = String(x.n); b.w = { t: mkTanda_(m, g, b), l: x.l }; return b; });
}
function mkSrPakai_(m, v) {
  const g = mkG_(m), s = mkI_(m), r = s.sr && s.sr.h && s.sr.h[Number(v)], per = mkPerWarna_(g); if (!r || m.ubah || m.gantung) return;
  if (s.sr.k !== JSON.stringify(mkButuh_(m, g, s))) { mkSrCari_(m); m.pesan = { t: s.sr ? "Jumlah yang dibutuhkan baru saja berubah, jadi sarannya dihitung ulang." : "Marker yang tersimpan sekarang sudah cukup, jadi tidak perlu saran lagi.", galat: true }; return; }
  mkSrIsi_(m, g, s, r.m.map(function (x) { const l = {}; if (per) g.it.warna.forEach(function (w, i) { if (x.w[i]) l[w] = x.w[i]; }); return { q: x.q, n: x.n, l: per ? l : null }; }));
}
function mkSrUrung_(m) { const s = mkI_(m), p = s.pakai; if (!p || m.gantung) return; mkSrBuang_(m, s.b); s.b = p.b; Object.assign(m.isi, p.isi); s.pakai = s.sr = null; }
/** Isi yang sekarang terlihat disalin ke kain lain barang yang sama; panjangnya tidak, karena lebar kainnya bisa lain. */
function mkSrSalin_(m, v) {
  const g = mkG_(m), s = mkI_(m), y = mkSrKembar_(m, g, s).filter(function (x) { return x[1] === Number(v); })[0], utuh = mkUtuh_(m, g, s); if (!y || m.gantung) return;
  mkSrIsi_(m, y[0], mkI_(m, y[0]), s.b.map(function (b) { return { q: mkIsi_(m, g, b), n: mkL_(m, b), l: utuh && b.w ? b.w.l : null, ada: mkPcs_(mkIsi_(m, g, b)) }; }).filter(function (x) { return x.ada; }));
  if (!utuh) mkI_(m, y[0]).b.forEach(function (b) { b.w = null; });
  mkI_(m, y[0]).maks = s.maks; m.a = y[1]; m.sdh = false;
}
/** Sesudah ketukannya, bagian saran yang terlihat: isi di bawahnya baru saja berganti. */
function mkSrAksi_(f, lihat) {
  const u = mkUbah_(f, lihat); return function (v) { u(v); const e = document.getElementById("mk-sr"), bd = document.querySelector("#pd-ml .pd-ml-bd"); if (e && bd) bd.scrollTop += e.getBoundingClientRect().top - bd.getBoundingClientRect().top - 12; };
}

/* ---------- menghitung saran ----------
 * W = [{ size: pcs yang masih perlu dipotong }] per warna, Z = [size], P = pcs terbanyak per lapis.
 * Jawaban: [{ m: [{ q: { size: pola }, w: [lapis per warna], n: jumlah lapis }], lebih, rinci: [[warna ke-, size, pcs]], lapis, saran }], yang disarankan dulu.
 * Tidak pernah ada yang kurang dan tidak pernah lebih dari P pcs per lapis; kelebihannya sekecil mungkin, lalu lapisnya sesedikit mungkin.
 * Hasilnya sama setiap kali dihitung: acaknya berbenih, dan yang membatasi jumlah langkah, bukan waktu. Diuji sendiri oleh uji/uji-saran-rasio.js. */

const SR_MARKER = 5, SR_HARGA_MARKER = 3, SR_HARGA_LAPIS = 0.05, SR_CUKUP = 2, SR_WAJAR = 0.08, SR_LAPIS = 1000;   // satu marker tambahan dianggap sepadan dengan 3 pcs lebih
function srJml_(a) { return a.reduce(function (t, x) { return t + x; }, 0); }
/** Semua kemungkinan isi satu size di K marker. */
function srSusunan_(K, P) {
  const q = Math.min(P, [0, 12, 8, 4, 3, 2][K]), a = [];
  (function isi(c) { if (c.length === K) { a.push(c); return; } for (let i = 0; i <= q; i++) isi(c.concat(i)); })([]);
  return a.sort(function (x, y) { return srJml_(x) - srJml_(y); });
}
/** Satu titik mulai untuk K marker: lapis per warna dicari, isi tiap size-nya selalu yang terbaik untuk lapis itu. benih menentukan acaknya. */
function srCoba_(O, K, P, C, benih, langkah) {
  const nW = O.length, nZ = O[0].length, nC = C.length; let sd = benih;
  const acak = function () { sd = (Math.imul(sd, 1103515245) + 12345) & 0x7fffffff; return sd / 0x7fffffff; };
  const jml = O.map(srJml_), besar = Math.max.apply(null, jml), hukum = benih % 2 ? 6 : Math.max(6, besar * 0.2);   // melewati P: separuh percobaan longgar (hasilnya lebih rapat), separuh ketat (selalu ketemu yang sah)
  const T = new Float64Array(nW * nC), pilih = new Int32Array(nZ), isi = new Array(K);
  const kolom = function (L, w) { for (let c = 0; c < nC; c++) { let t = 0; for (let m = 0; m < K; m++) t += C[c][m] * L[m][w]; T[w * nC + c] = t; } };
  const nilai = function (L) {
    let t = 0, kurang = 0; isi.fill(0);
    for (let z = 0; z < nZ; z++) {
      let b = Infinity, bk = 0, bc = 0;
      for (let c = 0; c < nC; c++) { let s = 0, k = 0; for (let w = 0; w < nW && s < b; w++) { const x = T[w * nC + c] - O[w][z]; if (x < 0) { s -= x * 5; k -= x; } else s += x; } if (s < b) { b = s; bk = k; bc = c; } }
      t += b; kurang += bk; pilih[z] = bc; for (let m = 0; m < K; m++) isi[m] += C[bc][m];
    }
    let l = 0; for (let m = 0; m < K; m++) { let n = 0; for (let w = 0; w < nW; w++) n += L[m][w]; l += n; if (isi[m] > P) { t += (isi[m] - P) * hukum; kurang++; } if (n > SR_LAPIS) { t += (n - SR_LAPIS) * 5; kurang++; } }
    return { t: t + l * SR_HARGA_LAPIS, sah: kurang === 0 };
  };
  const salin = function (L) { return L.map(function (x) { return x.slice(); }); }, simpan = function (u, L) { return { t: u.t, L: salin(L), q: Array.from(pilih, function (c) { return C[c]; }) }; };
  let L = Array.from({ length: K }, function () { const f = (0.15 + acak() * 0.85) * Math.max(1, besar / P) / Math.max(1, K - 1); return jml.map(function (j) { return Math.max(0, Math.round(f * j / besar + (acak() - 0.5) * 2)); }); });
  for (let w = 0; w < nW; w++) kolom(L, w);
  let v = nilai(L), suhu = Math.max(4, besar / 12), baik = null; const suhu0 = suhu, turun = Math.pow(0.12 / suhu, 1 / langkah), lompat = benih % 3 ? besar / P / 5 : 0;   // order besar: langkahnya lebar dulu, mengecil bersama suhunya
  for (let i = 0; i < langkah; i++) {
    const m = Math.floor(acak() * K), d = (acak() < 0.5 ? 1 : -1) * (1 + Math.floor(acak() * lompat * suhu / suhu0)), r = acak(), ubah = [], lama = salin(L);
    if (r < 0.22) for (let w = 0; w < nW; w++) { L[m][w] = Math.max(0, L[m][w] + d); ubah.push(w); }
    else { const w = Math.floor(acak() * nW), n = K > 1 && r < 0.5 ? Math.floor(acak() * K) : m; L[m][w] = Math.max(0, L[m][w] + d * (r > 0.9 ? 2 : 1)); if (n !== m) L[n][w] = Math.max(0, L[n][w] - d); ubah.push(w); }
    ubah.forEach(function (w) { kolom(L, w); });
    const u = nilai(L);
    if (u.t <= v.t || acak() < Math.exp((v.t - u.t) / suhu)) { v = u; if (u.sah && (!baik || u.t < baik.t - 1e-9)) baik = simpan(u, L); }
    else { L = lama; ubah.forEach(function (w) { kolom(L, w); }); }
    suhu *= turun;
  }
  if (!baik) return null;
  /* yang terbaik dirapikan: selama ada satu perubahan kecil yang membuatnya lebih murah dan tetap sah */
  L = salin(baik.L); for (let w = 0; w < nW; w++) kolom(L, w); v = nilai(L);
  for (let maju = true, putar = 0; maju && putar < 6; putar++) {
    maju = false;
    for (let m = 0; m < K; m++) for (let w = 0; w < nW; w++) for (let n = 0; n < K; n++) for (let d = -1; d < 2; d += 2) {
      const a = L[m][w], b = L[n][w]; if (a + d < 0 || n !== m && b - d < 0) continue;
      L[m][w] = a + d; if (n !== m) L[n][w] = b - d; kolom(L, w); const u = nilai(L);
      if (u.sah && u.t < v.t - 1e-9) { v = u; maju = true; baik = simpan(u, L); } else { L[m][w] = a; L[n][w] = b; kolom(L, w); }
    }
  }
  return baik;
}
/** Susunan yang selalu sah: size yang jumlahnya berdekatan dikumpulkan, satu pola per size. Dipakai kalau pencariannya tidak ketemu. */
function srDasar_(O, P) {
  const nZ = O[0].length, jml = O[0].map(function (_, z) { return srJml_(O.map(function (o) { return o[z]; })); }), urut = jml.map(function (_, z) { return z; }).filter(function (z) { return jml[z]; }).sort(function (a, b) { return jml[b] - jml[a]; }), K = Math.ceil(urut.length / P), q = Array.from({ length: nZ }, function () { return new Array(K).fill(0); });
  urut.forEach(function (z, i) { q[z][Math.floor(i / P)] = 1; });
  return { L: Array.from({ length: K }, function (_, m) { return O.map(function (o) { return Math.max.apply(null, o.map(function (n, z) { return q[z][m] ? n : 0; })); }); }), q: q };
}
/** Hasil satu jumlah marker -> bentuk yang dipakai layar. Rasio yang sama digabung jadi satu marker. */
function srRapikan_(b, O, Z) {
  const m = b.L.map(function (l, i) { const q = {}; Z.forEach(function (z, k) { if (b.q[k][i]) q[z] = b.q[k][i]; }); return { q: q, w: l.slice(), n: srJml_(l) }; }).filter(function (x) { return x.n && Object.keys(x.q).length; }).reduce(function (a, x) {
    const k = a.filter(function (y) { return JSON.stringify(y.q) === JSON.stringify(x.q); })[0]; if (k) { k.n += x.n; k.w = k.w.map(function (n, i) { return n + x.w[i]; }); } else a.push(x); return a;
  }, []), rinci = [];
  O.forEach(function (o, w) { Z.forEach(function (z, k) { const x = m.reduce(function (t, y) { return t + (y.q[z] || 0) * y.w[w]; }, 0) - o[k]; if (x) rinci.push([w, z, x]); }); });
  m.sort(function (x, y) { return y.n - x.n; });
  return { m: m, lebih: srJml_(rinci.map(function (x) { return x[2]; })), rinci: rinci, lapis: srJml_(m.map(function (x) { return x.n; })) };
}
/** -> { kerja: [f], hasil: f }. Tiap f() sepotong kecil, supaya layarnya tidak membeku; sesudah semuanya, hasil() memberi jawabannya. */
function srPotongan_(W, Z, P) {
  const O = W.map(function (w) { return Z.map(function (z) { return Math.max(0, Number(w[z]) || 0); }); }), ada = O.some(srJml_), a = [], per = {};
  const cukup = function (K) { for (let k = 1; k < K; k++) if (per[k] && srRapikan_(per[k], O, Z).lebih <= SR_CUKUP) return true; return false; };   // sudah pas: marker tambahan tidak dihitung
  const satu = function (K, C, i) { return function () { if (cukup(K)) return; const b = srCoba_(O, K, P, C, 2 * (7919 * K + 104729 * i) + i % 2, [0, 400, 900, 1100, 1100, 900][K]); if (b && (!per[K] || b.t < per[K].t - 1e-9)) per[K] = b; }; };
  if (ada) for (let K = 1; K <= SR_MARKER; K++) { const C = srSusunan_(K, P); for (let i = 0; i < [0, 2, 8, 24, 10, 6][K]; i++) a.push(satu(K, C, i)); }
  return { kerja: a, hasil: function () {
    if (!ada) return []; if (!Object.keys(per).length) per[0] = srDasar_(O, P);
    const h = []; Object.keys(per).map(Number).sort(function (x, y) { return x - y; }).forEach(function (K) { const r = srRapikan_(per[K], O, Z), l = h[h.length - 1]; if (!l || r.lebih < l.lebih) { if (l && r.m.length <= l.m.length) h.pop(); h.push(r); } });   // marker lebih banyak hanya kalau kelebihannya turun
    const nilai = function (r) { return r.lebih + SR_HARGA_MARKER * r.m.length + SR_HARGA_LAPIS * r.lapis; }; let s = 0; h.forEach(function (r, i) { if (nilai(r) < nilai(h[s])) s = i; });
    h[s].saran = true; const utama = h[s], total = srJml_(O.map(srJml_));
    return h.slice(Math.max(0, s - 1), s + 2).filter(function (r) { return r.saran || r.lebih <= total * SR_WAJAR && (r.m.length < utama.m.length || utama.lebih - r.lebih >= SR_HARGA_MARKER); }).sort(function (x, y) { return (y.saran ? 1 : 0) - (x.saran ? 1 : 0); });   // tetangganya hanya kalau kelebihannya masih wajar
  } };
}

/* ============================================================
 * 4. POTONG ULANG DAN PANEL KLIEN
 * ============================================================
 * Satu baris SD Gelaran tanpa marker (simpanGelaran, jenis "Re-cut" atau "Panel Klien"): kainnya terhitung, bajunya tidak. Panel klien mendapat surat
 * jalan (cetak jenis=sjpotongan). Potong ulang sesudah QC Potong membawa ID pemeriksaannya (SP_RECUT_QC_GELARAN), selama warnanya sama. */

function mkU0_(po) { return { j: "mkulang", po: po, d: null, jenis: "Re-cut", i: -1, w: "", kn: "", panel: "", kain: "", alasan: "", line: "", qc: null, kunci: rjdKunciKirimBaru_(), galat: "", sibuk: "", gantung: false, kotor: false }; }
function mkUlang_(po) {
  const k = "mkulang|" + po, l = FP_DRAF[k], m = l && (l.sibuk || l.gantung || l.kotor) ? l : FP_DRAF[k] = mkU0_(po), q = window.SP_RECUT_QC_GELARAN;
  m.pesan = m.gantung ? { t: FP_PUTUS_JARING, galat: true } : null;
  if (!m.kotor && q && q.idQC && (q.po || window.SP_PO_AKTIF) === po) { m.qc = q; m.w = pdT_(q.warna); }
  mkUlangPasang_(m); pdMlBuka_(m); mkMuat_(po);
}
function mkUlangPasang_(m) {
  m.d = mkData_(m.po) || m.d; m.galat = mkX_(m.po).galat; if (!m.d) return;
  const a = m.d.daftarItem || []; if (a.length === 1) m.i = 0;
  if (m.i < 0 && m.w) { const b = a.map(function (x, i) { return (x.warna || []).indexOf(m.w) !== -1 ? i : -1; }).filter(function (i) { return i >= 0; }); if (b.length === 1) m.i = b[0]; }
  if (a[m.i]) mkUlangIkut_(m);
}
/** Pilihan yang tinggal satu diisi; pilihan yang tidak ada di barang ini dilepas. */
function mkUlangIkut_(m) {
  const it = (m.d.daftarItem || [])[m.i], w = it.warna || [], k = it.jenisKain || [];
  if (w.length === 1) m.w = w[0]; else if (w.indexOf(m.w) === -1) m.w = "";
  if (k.length === 1) m.kn = k[0]; else if (k.length && k.indexOf(m.kn) === -1) m.kn = "";
}
function mkPil_(judul, aksi, a, kini) {
  return '<div><span class="pd-lbl">' + judul + '</span><div aria-label="' + pdE_(judul) + '" class="mk-pil" role="group">' + a.map(function (x) { return '<button aria-pressed="' + (String(x[0]) === String(kini)) + '" data-pd="' + aksi + '" data-v="' + pdE_(x[0]) + '" id="' + aksi + "-" + pdE_(x[0]) + '" type="button">' + pdE_(x[1]) + '</button>'; }).join("") + '</div></div>';
}
function mkUlangKartu_(m) {
  const ul = m.jenis === "Re-cut", g = { judul: ul ? "Potong ulang" : "Panel klien", siapa: mkSiapa_(m.po), bd: "pd-form", kls: "mk-md2", kakiKls: "fp-kaki" };
  if (!m.d) return Object.assign(g, { isi: m.galat ? pdUlangHtml_(m.galat, "mkUlangi", "") : spMuatHtml_("Memuat order..."), kakiKls: "" });
  const a = m.d.daftarItem || [], it = a[m.i], satu = function (t) { return [t, t]; };
  if (!a.length) return Object.assign(g, { isi: pdKosong_("Order ini belum punya rincian barang", "Lengkapi warna dan size-nya lewat Edit PO."), kaki: pdTombol_("Tutup", "tutup", "") });
  if (!pdBoleh_("gelar")) return Object.assign(g, { judul: "Potong ulang dan panel klien", isi: fpLihatSaja_("cutting") + (mkUlangHtml_(m.po) || pdKosong_("Belum ada", "Order ini belum pernah dipotong ulang.")), kaki: pdTombol_("Tutup", "tutup", "") });
  const line = (window.SP_DAFTAR_LINE || []).filter(function (l) { return l.aktif !== false; }).map(function (l) { return [pdT_(l.idLine), pdT_(l.namaLine) || pdT_(l.idLine)]; });
  return Object.assign(g, { isi: '<div aria-label="Jenis" class="pd-seg" role="group">' + [["Re-cut", "Potong ulang", "ganti panel cacat"], ["Panel Klien", "Panel klien", "diminta klien"]].map(function (x) { return '<button aria-pressed="' + (m.jenis === x[0]) + '" data-pd="mkuJenis" data-v="' + x[0] + '" id="mkuJ-' + x[0].charAt(0) + '" type="button">' + x[1] + '<small>' + x[2] + '</small></button>'; }).join("") + '</div>' +
      (ul && m.qc ? '<p class="pd-cttn pd-kotak"><span>Mengganti <b>' + pdN_(m.qc.afkir) + ' pcs</b> afkir QC Potong warna ' + pdE_(m.qc.warna) + '.</span></p>' : "") +
      (a.length > 1 ? mkPil_("Barang", "mkuBarang", mkBarang_(m.d).filter(function (x) { return x.it; }).map(function (x) { return [x.i, x.nama]; }), m.i) : "") + (it && (it.warna || []).length > 1 ? mkPil_("Warna", "mkuWarna", it.warna.map(satu), m.w) : "") +
      (it && (it.jenisKain || []).length > 1 ? mkPil_("Kain", "mkuKain", it.jenisKain.map(satu), m.kn) : it && !(it.jenisKain || []).length ? mkFl_("Jenis kain", "u|kn", m.kn, { ph: "mis. Katun" }) : "") +
      '<div class="mk-dua">' + mkFl_("Panel", "u|panel", m.panel, { ph: "mis. Lengan" }) + mkFl_("Kain terpakai (m)", "u|kain", m.kain, { des: true, ph: "0" }) + '</div>' + mkFl_(ul ? "Sebabnya" : "Untuk apa", "u|alasan", m.alasan, { ph: ul ? "mis. kain cacat" : "mis. contoh bordir", maks: 200 }) +
      (ul && line.length ? mkPil_("Untuk line (boleh kosong)", "mkuLine", line, m.line) : "") + '<p class="pd-lun mk-kt">Memakai kain, tapi tidak menambah jumlah baju.</p>',
    kaki: pdTombolUtama_(m, "Simpan", "mkuSimpan") });
}
function mkUlangAktif_() { const m = PD_ML; return m && m.j === "mkulang" && m.d && !m.sibuk && pdBoleh_("gelar") ? m : null; }
function mkUlangUbah_(f) { return function (v) { const m = mkUlangAktif_(); if (!m) return; f(m, v); m.kotor = true; m.pesan = null; pdMlGambar_(); }; }
function mkUlangSimpan_() {
  const m = mkUlangAktif_(); if (!m) return;
  const it = (m.d.daftarItem || [])[m.i], n = mkDes_(m.kain), tolak = function (t, id) { m.pesan = { t: t, galat: true }; fpGambar_(id); };
  if (!m.gantung) {
    if (!it) return tolak("Pilih barangnya."); if (!m.w) return tolak("Pilih warnanya."); if (!pdT_(m.kn)) return tolak("Pilih kainnya.", "mk-x-u|kn");
    if (!pdT_(m.panel)) return tolak("Isi panel yang dipotong.", "mk-x-u|panel"); if (isNaN(n)) return tolak("Kain " + pdT_(m.kain) + " tidak terbaca. Pakai koma sekali saja, mis. 1,5.", "mk-x-u|kain"); if (!n) return tolak("Isi kain yang terpakai.", "mk-x-u|kain");
  }
  if (!pdSesi_()) return;
  const ul = m.jenis === "Re-cut", qc = ul && m.qc && m.qc.warna === m.w ? m.qc.idQC : "";
  m.sibuk = "Menyimpan..."; pdMlPesan_(""); pdMlGambar_();
  pdKirim_("simpanGelaran", { idPermintaan: m.kunci, idPurchaseOrder: m.po, jenisGelaran: m.jenis, idMarker: "", noSO: it.noSO || "", brand: it.brand, artikel: it.artikel, style: it.style, warna: m.w, jenisKain: pdT_(m.kn), komponen: pdT_(m.panel), kainTerpakai: n, satuanKain: "m", jumlahLapis: 0, alasan: pdT_(m.alasan), untukLine: ul ? m.line : "", recutDariQC: qc }).then(function (r) {
    m.sibuk = "";
    if (!r.h) { m.gantung = !!r.putus; pdMlGagal_(m, "Belum tercatat", r.putus ? FP_PUTUS_JARING : pdT_(r.teks).replace(/ -- /g, ", ")); return; }
    m.gantung = m.kotor = false; delete FP_DRAF["mkulang|" + m.po]; if (qc && window.SP_RECUT_QC_GELARAN && window.SP_RECUT_QC_GELARAN.idQC === qc) window.SP_RECUT_QC_GELARAN = null;
    if (PD_ML === m) pdMlTutup_(); mkTersimpan_(m.po);
    pdKabar_("Tercatat" + (r.h.sudahTercatat ? " sebelumnya, tidak dicatat dua kali" : "") + ". Jumlah baju tidak berubah.");
  });
}
function mkUlangBatal_(v) {
  const i = v.indexOf("|"), id = v.slice(0, i), po = v.slice(i + 1), x = ((mkX_(po).d || {}).potongUlang || []).filter(function (y) { return y.idGelaran === id; })[0]; if (!x || !pdBoleh_("gelar") || !pdSesi_()) return;
  const kl = mkPanelKlien_(x);
  rjdKartu_({ id: "mk-batal", judul: kl ? "Batalkan panel klien" : "Batalkan potong ulang", siapa: "<b>" + pdE_(x.komponen) + "</b> &#183; " + pdE_([pdT_(x.style) || pdT_(x.artikel), x.warna].filter(Boolean).join(" ")) + ", " + mkRp_(x.kainTerpakai) + " " + pdE_(x.satuanKain || "m"),
    ket: "Kainnya tidak lagi dihitung terpakai. Barisnya tidak dihapus, hanya ditandai batal." + (kl && x.noSuratJalan ? " Surat jalan " + pdE_(x.noSuratJalan) + " yang sudah dicetak tidak ikut ditarik." : ""), isian: [{ nama: "alasan", label: "Alasan pembatalan", maks: 300 }], tombol: "Batalkan", bahaya: true, diLuar: function (t) { if (t) pdKabarTetap_("Belum dibatalkan", t); },
    kirim: function (n) {
      return pdKirim_("batalkanGelaran", { idGelaran: id, alasan: pdT_(n.alasan) }).then(function (r) {
        if (!r.h) { mkMuat_(po, true); return r.putus ? "Jawaban server tidak sampai, jadi belum pasti dibatalkan. Daftarnya sedang dimuat ulang: lihat di sana." : pdT_(r.teks).replace(/ -- /g, ", "); }
        mkTersimpan_(po); pdKabar_((kl ? "Panel klien" : "Potong ulang") + " dibatalkan."); return true;
      });
    } });
}

/* ============================================================
 * 5. TAB MARKER DAN GELARAN YANG LAMA
 * ============================================================
 * Semua jalan masuk ke kedua tab ini (Semua menu, kotak Cari, tautan dari halaman Cutting) mendarat di rupa baru. Tab Marker: isi lamanya tidak
 * dimuat. Tab Gelaran: hanya formnya yang diganti; Gelaran Tercatat, Set Lengkap, Roll Kain, dan Rekap Kain tetap. */

/** Dipanggil fpBuka_ -> true kalau isi lamanya tidak perlu dimuat, undefined kalau bukan tab ini. */
function mkTabBuka_(t) {
  if (!MK_ADA || t !== "marker" && t !== "gelar") return undefined;
  const p = pdPanelEl_(t), wadah = t === "marker" ? p : document.getElementById("sp-gl-sec-catat"); if (!p || !wadah) return undefined;
  let el = document.getElementById("mk-tab-" + t);
  if (!el) { el = document.createElement("div"); el.id = "mk-tab-" + t; el.className = "pd-panel mk-tb"; wadah.insertBefore(el, wadah.firstChild); }
  wadah.classList.add("mk-ganti"); wadah.classList.toggle("mk-lama", !!MK_S.lama[t]);
  const po = pdT_(window.SP_PO_AKTIF); if (t === "marker" && po && !MK_S.lama[t]) mkMuat_(po);
  mkTabGambar_(t); return t === "marker" && !MK_S.lama[t];
}
function mkTabGambar_(t) {
  const el = document.getElementById("mk-tab-" + t); if (!el) return false;
  const po = pdT_(window.SP_PO_AKTIF), lama = !!MK_S.lama[t], kartu = function (judul, ket, isi) { return '<div class="pd-kartu"><div class="pd-kj"><h2>' + judul + '</h2><span>' + ket + '</span></div>' + isi + '</div>'; };
  const ganti = '<div class="mk-kk mk-kkt">' + (t === "gelar" && !lama ? '<a class="fp-tt" href="/p/cutting.html">Gelaran biasa dicatat di Cutting per roll</a>' : "") + '<button class="mk-t fp-tt" data-pd="mkLama" data-v="' + t + '" type="button">' + (lama ? "Kembali ke tampilan baru" : t === "marker" ? "Form lama: semua marker, batalkan banyak sekaligus" : "Buka form lama") + '</button></div>';
  if (lama) { pdTulis_(el, '<div class="pd-kartu">' + ganti + '</div>'); return true; }
  if (!po) { pdTulis_(el, kartu(t === "marker" ? "Marker" : "Potong ulang atau panel klien", "", pdKosong_("Pilih order dulu", "Cari ordernya di kotak di atas.")) ); return true; }
  if (t === "gelar") { pdTulis_(el, kartu("Potong ulang atau panel klien", "", '<p class="mk-ktb">Memakai kain, tapi tidak menambah jumlah baju.</p><div class="mk-kkt">' + pdTombol_("Catat", "mkUlang", po, "pd-ut") + '</div>' + ganti)); return true; }
  const X = mkX_(po);
  pdTulis_(el, kartu("Marker", X.d ? pdN_((X.d.marker || []).length) + " tercatat" : "", X.d ? (X.galat ? pdUlangHtml_(X.galat, "mkUlangi", "") : "") + '<div class="mk-lht">' + (mkDaftar_(po, X.d) || pdKosong_("Order ini belum punya rincian barang", "Lengkapi warna dan size-nya lewat Edit PO.")) + '</div>' + ganti : X.galat ? pdUlangHtml_(X.galat, "mkUlangi", "") : spMuatHtml_("Memuat marker...")));
  return true;
}

/* ---------- sambungan ---------- */

if (MK_ADA) (function () {
  const belah = function (v) { const i = v.indexOf("|"); return i < 0 ? ["", v] : [v.slice(0, i), v.slice(i + 1)]; }, gambarBelakang = function () { const t = window.SP_TAB; if (t === "pdorder") pdGambarOrder_(); else mkTabGambar_(t); };
  PD_RINCI.marker = ["getMarkerPO", function (po) { return { idPurchaseOrder: po }; }];
  PD_KARTU.marker = mkKartu_; PD_KARTU.marker.hitung = mkHitung_; PD_KARTU.mkrinci = mkRinciKartu_; PD_KARTU.mkulang = mkUlangKartu_;
  PD_KARTU.marker.segar = function (m, apa, po, b) { if (apa !== "po" || b !== "marker" || po !== m.po) return; mkPasang_(m); if (!m.sibuk) pdMlGambar_(false, true); mkHitung_(m); };
  PD_KARTU.mkulang.segar = function (m, apa, po, b) { if (apa !== "po" || b !== "marker" || po !== m.po) return; mkUlangPasang_(m); if (!m.sibuk) pdMlGambar_(false, true); };
  PD_KARTU.mkrinci.segar = function (m, apa, po, b) { if (apa === "po" && b === "marker" && po === m.po) { if (m.dari) mkPasang_(m.dari); if (!m.sibuk) pdMlGambar_(false, true); } };
  PD_KARTU.mkwarna = mkWarnaKartu_; PD_KARTU.mkwarna.hitung = mkWarnaHitung_;
  PD_KARTU.mkwarna.segar = function (m, apa, po, b) { if (apa !== "po" || b !== "marker" || po !== m.po || m.sibuk) return; mkWarnaIsi_(m); if (!m.kotor) pdMlGambar_(); else pdMlGambar_(false, true); mkWarnaHitung_(m); };
  Object.assign(PD_AKSI, {
    mkBaru: function (v) { const a = belah(v); mkBuka_(a[1], Number(a[0])); },
    mkWarna: mkWarna_, mkWarnaAuto: mkWarnaAuto_, mkWarnaSimpan: mkWarnaSimpan_, mkRinci: mkRinci_, mkBetul: function (v) { const a = belah(v); mkBetulkan_(a[1], a[0]); }, mkBatal: mkBatal_, mkNama: mkNamaGanti_, mkUlang: mkUlang_, mkUlangBatal: mkUlangBatal_, mkSimpan: mkSimpan_, mkuSimpan: mkUlangSimpan_,
    mkLihat: function (k) { MK_S.lihat[k] = !MK_S.lihat[k]; gambarBelakang(); if (PD_ML && PD_ML.j === "marker") pdMlGambar_(); },
    mkLama: function (t) { MK_S.lama[t] = !MK_S.lama[t]; spSwitchTab(t); },
    mkUlangi: function () { const m = PD_ML, po = m ? m.po : pdT_(window.SP_PO_AKTIF); if (!po) return; mkMuat_(po, true); if (m) { m.galat = ""; pdMlGambar_(); } else gambarBelakang(); },
    mkPilih: mkUbah_(function (m, i) { m.a = Number(i); m.sdh = false; }, true), mkKain: mkUbah_(function (m) { mkI_(m).bb = true; return "mk-x-g|lebar"; }, true), mkSdh: mkUbah_(function (m) { m.sdh = !m.sdh; }, true),
    mkLain: mkUbah_(function (m, id) { const b = mkDi_(m, id); if (b) b.buka = !b.buka; }, true),
    mkTambah: mkUbah_(function (m) { const b = mkBlok_(); mkI_(m).b.push(b); return "fp-k-" + b.id + "-0"; }, true),
    mkBuang: mkUbah_(function (m, id) { const s = mkI_(m); s.b = s.b.filter(function (b) { return b.id !== id; }); s.b.forEach(function (b) { b.w = null; }); if (!s.b.length) s.b.push(mkBlok_()); Object.keys(m.isi).forEach(function (k) { if (k.indexOf(id + "|") === 0) delete m.isi[k]; }); }),
    mkPas: mkUbah_(function (m, id) { const b = mkDi_(m, id), n = b ? mkPas_(m, mkG_(m), mkI_(m), b) : 0; if (n) m.isi[id + "|#"] = String(n); }),
    mkSaran: mkSrAksi_(function (m) { if (m.ubah || m.gantung) return; mkSrCari_(m); return "mk-sr-" + (mkI_(m).maks || MK_SR_AWAL); }, true), mkSrMaks: mkUbah_(function (m, v) { if (m.ubah || m.gantung || MK_SR_MAKS.indexOf(Number(v)) === -1) return; mkI_(m).maks = Number(v); mkSrCari_(m); return "mk-sr-" + v; }, true),
    mkSrTutup: mkSrAksi_(function (m) { mkI_(m).sr = null; }, true), mkSrPakai: mkSrAksi_(mkSrPakai_), mkSrUrung: mkSrAksi_(mkSrUrung_), mkSrSalin: mkSrAksi_(mkSrSalin_),
    mkLepas: mkUbah_(function (m, v) { const a = belah(v), b = mkDi_(m, a[0]); if (b) b[a[1]] = []; }),
    mkKosong: mkUbah_(function (m) { m.s = {}; m.isi = {}; m.jadi = []; m.pulih = m.gantung = m.berkas = false; m.a = 0; mkDrafSimpan_(m); m.kotor = false; }, true),
    mkFoto: function (i) { const m = PD_ML, x = m && m.j === "mkrinci" ? mkCari_(m.po, m.id) : null, f = x ? mkFoto_(x) : []; if (f[i]) fpFotoBuka_(f, Number(i)); },
    mkBerkasLagi: function () { const m = PD_ML; if (m && m.j === "mkrinci") mkBerkasKirim_(m); }, mkBerkasUrung: function () { const m = PD_ML; if (!m || m.j !== "mkrinci" || m.sibuk) return; m.tunda = null; m.pesan = null; mkMuat_(m.po, true); pdMlGambar_(); },
    mkuJenis: mkUlangUbah_(function (m, v) { m.jenis = v; }), mkuBarang: mkUlangUbah_(function (m, v) { m.i = Number(v); mkUlangIkut_(m); }), mkuWarna: mkUlangUbah_(function (m, v) { m.w = v; }), mkuKain: mkUlangUbah_(function (m, v) { m.kn = v; }), mkuLine: mkUlangUbah_(function (m, v) { m.line = m.line === v ? "" : v; })
  });
  /** "id kotak|medan", "g|medan" (kain barang yang tampil), "u|medan" (potong ulang). Tidak menggambar ulang: hanya angka turunannya yang ditulis lagi. */
  document.addEventListener("input", function (ev) {
    const t = ev.target, v = t && t.getAttribute ? t.getAttribute("data-mk") : null, m = v === null ? null : PD_ML; if (!m || m.sibuk) return;
    const a = belah(v), x = a[0] === "u" ? m : a[0] === "g" ? mkI_(m) : mkDi_(m, a[0]); if (!x) return;
    if (t.inputMode === "decimal") { const b = t.value.replace(/[^\d.,]/g, ""); if (b !== t.value) t.value = b; }
    x[a[1]] = t.value; if (v === "g|lebar") x.ketik = true; m.kotor = true; if (m.pesan) pdMlPesan_(""); if (m.j === "marker") mkHitung_(m);
  });
  document.addEventListener("change", function (ev) {
    const t = ev.target, v = t && t.getAttribute ? t.getAttribute("data-mk-berkas") : null, m = v === null ? null : PD_ML; if (!m || m.sibuk || !t.files || !t.files.length) return;
    const a = belah(v); if (a[0] === "r") return mkBerkas_(m, a[1], t.files);
    const b = mkDi_(m, a[0]), s = mkSaring_(t.files); if (!b) return;
    b[a[1]] = b[a[1]].concat(s.a); m.kotor = true; m.pesan = s.t ? { t: s.t, galat: true } : null; fpGambar_(t.id);
  });
  FP_PO.marker = function (po) { mkBuka_(po); }; FP_PO.gelar = mkUlang_;
  const g = PD_CATAT.filter(function (x) { return x[0] === "Potong"; })[0];
  if (g) g[1] = [["marker", "Marker", "Pola"]].concat(g[1].filter(function (x) { return x[0] !== "gelar"; }), [["gelar", "Potong ulang", "Cutting"]]);
})();
