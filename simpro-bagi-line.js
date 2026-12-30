/* ============================================================
 * BAGI POTONGAN KE LINE (16 Des 2026; Femri memilih opsi B dari dua pratinjau; butuh gs yang punya rute simpanDistribusiBanyak)
 * ============================================================
 * Satu kartu untuk satu order: pilih semua line yang dapat bagian, isi per size, simpan sekali. PD_KARTU.bagi di #pd-ml.
 * Hanya dimuat di /p/produksi.html, SESUDAH simpro-form-produksi.js (kisi size, draf, sambungan FP_PO) dan SEBELUM simpro-spk.js. Kalau berkas ini
 * gagal dimuat, yang terbuka form satu line yang lama (subtab Bagi ke Line). Form lama itu cadangan, bukan kode mati.
 *
 * TIDAK ADA RUMUS SISA DI SINI: "siap dibagi" = `sisa` per size dari rute getPOUntukDistribusi, sama dengan form lama. Yang dihitung di layar hanya
 * jumlah yang sedang diketik. Server memeriksanya lagi di dalam kuncinya: satu line salah = tidak ada yang tersimpan.
 *
 * Keadaan kartu (m): po, d (jawaban server), it (barang, blBarang_), ln (line yang dipilih: { id, nama, buka, auto, tgl, tl, tb, lain, target, penerima,
 * catatan }), pilih (sedang memilih line), mau (line yang dicentang), tgl dan tl (tanggal serah bersama), isi ("idLine|kunci barang|size" -> teks),
 * kunci (ID Permintaan: tetap sama sampai tersimpan, jadi kirim ulang tidak pernah tercatat dua kali), gantung (jawaban simpan tidak sampai), jadi.
 * `auto` = "Sisanya untuk line ini": isinya selalu sisa yang belum dibagikan ke line lain; paling banyak satu line.
 *
 * Angka yang berubah sambil mengetik ditulis di [data-bl-h], diisi PD_KARTU.bagi.hitung. Di markupnya kotak itu kosong, jadi data yang tiba di
 * belakang layar tidak menggambar ulang kartu yang sedang diisi (pdMlGambar_ membandingkan markupnya).
 * Potongan yang diambil klien dicatat di kartu kedua, "Potongan diambil klien" (kl*_ di bawah), dibuka dari sebelah angka "Siap dibagi".
 * Hak: tab "bagi" = bagian ppic (SP_BAGIAN_TAB, keputusan v149: tim loading menyiapkan, tidak memutuskan); bagian lain hanya melihat.
 * Kartu "Pindahkan potongan" (simpro-pindah-line.js, m.j = "pindah") memakai isian, draf, dan pengirim yang sama: kolamnya sisa di tangan satu line.
 * Yang berbeda ditanyakan lewat m.j di tempatnya masing-masing.
 * Semua kelas berawalan bl-; gayanya di simpro-bagi-line.css. PENJAGA: uji/jalan245.py; servernya segmen FV di uji-gs.js. */

const BL_ADA = typeof FP_ADA !== "undefined" && FP_ADA, BL_KOLOM_MAKS = 8;   // lebih dari delapan size: laptop pun memakai kartu per line, bukan tabel

/* ---------- barang, line, tanggal ---------- */

/** Baris rincian order -> barang yang bisa dibagi. Warna yang tertulis dua kali di rincian order dihitung sekali: sisanya memang satu. */
function blBarang_(d) {
  const ada = {}, a = (d.baris || []).filter(function (b) { const k = blKunci_(b); if (ada[k]) return false; ada[k] = true; return true; });
  const satu = pdUnik_(a.map(function (b) { return [b.artikel, b.style].map(pdT_).join("|"); })).length < 2, hasil = a.map(function (b) {
    const n = pdNama_(b.artikel, b.style), sz = fpUkuranUrut_(Object.keys(b.sisa || {}).filter(function (s) { return b.sisa[s] > 0; })), belum = b.belumPotong || {};
    return { k: blKunci_(b), b: b, nama: satu ? pdT_(b.warna) || n.nama : n.gaya || n.nama, ket: satu ? "" : pdT_(b.warna), sisa: b.sisa || {}, sz: sz, n: fpJumlah_(sz, function (s) { return b.sisa[s]; }), dasar: Number(b.totalTersedia) || 0, belum: sz.some(function (s) { return belum[s]; }), sm: -1 };
  });
  hasil.forEach(function (y, i) {   // "Samakan dengan Atasan": barang lain berwarna sama yang tampil lebih dulu dan punya size yang sama
    if (y.n && y.ket) for (let j = 0; j < i && y.sm < 0; j++) if (hasil[j].n && hasil[j].ket.toLowerCase() === y.ket.toLowerCase() && y.sz.some(function (s) { return hasil[j].sz.indexOf(s) !== -1; })) y.sm = j;
  });
  return hasil;
}
function blKunci_(b) { return [b.brand, b.artikel, b.style, b.warna].map(pdT_).join("||"); }
function blNamaBarang_(y) { return pdE_(y.nama) + (y.ket ? ' <i>' + pdE_(y.ket) + '</i>' : ""); }
function blSebut_(y) { return [y.nama, y.ket].filter(Boolean).join(" "); }
function blBisa_(m) { return m.it.filter(function (y) { return y.n > 0; }); }
function blLine_(m, id) { return (m.d.daftarLine || []).filter(function (l) { return pdT_(l.idLine) === id; })[0] || { idLine: id, namaLine: pdLine_(id) }; }
function blNama_(m, id) { return pdT_(blLine_(m, id).namaLine) || id; }
/** Tim Sampel dikenali dari jenis atau namanya, sama dengan jmLineSampel_ di simpro-jadwal.js. */
function blSampel_(m) { return (m.d.daftarLine || []).filter(function (l) { return /sampel/i.test(pdT_(l.jenis) + " " + pdT_(l.namaLine)); })[0]; }
function blPegang_(id) { const p = pdData_("bagi").pegang; return p ? Number(p[id]) || 0 : null; }

function blKemarin_() {
  const a = spHariIniLokal_().split("-").map(Number), t = new Date(a[0], a[1] - 1, a[2] - 1);
  return [t.getFullYear(), String(t.getMonth() + 1).padStart(2, "0"), String(t.getDate()).padStart(2, "0")].join("-");
}
/** x = kartunya (tanggal bersama) atau satu line yang tanggalnya sendiri. */
function blIso_(x) { return x.tgl === "0" ? spHariIniLokal_() : x.tgl === "1" ? blKemarin_() : /^\d{4}-\d{2}-\d{2}$/.test(x.tl) ? x.tl : ""; }
function blIsoLine_(m, l) { return blIso_(l.tgl ? l : m); }
function blTglTeks_(iso) { return iso ? pdTgl_(iso) : "pilih tanggal"; }

/* ---------- hitungan atas yang sedang diketik ---------- */

function blLain_(m, l, y, s) { return fpJumlah_(m.ln, function (x) { return x === l || x.auto ? 0 : fpAngka_(m, x.id + "|" + y.k + "|" + s); }); }
function blQty_(m, l, y, s) { return l.auto ? Math.max(0, y.sisa[s] - blLain_(m, l, y, s)) : fpAngka_(m, l.id + "|" + y.k + "|" + s); }
function blPakai_(m, y, s) { return fpJumlah_(m.ln, function (l) { return blQty_(m, l, y, s); }); }
function blQtyBarang_(m, l, y) { return fpJumlah_(y.sz, function (s) { return blQty_(m, l, y, s); }); }
function blQtyLine_(m, l) { return fpJumlah_(blBisa_(m), function (y) { return blQtyBarang_(m, l, y); }); }
function blTotal_(m) { return fpJumlah_(m.ln, function (l) { return blQtyLine_(m, l); }); }
function blSiap_(m) { return fpJumlah_(m.it, function (y) { return y.n; }); }
/** [{ y, s, n }] yang dibagikan melebihi siapnya. */
function blLebih_(m) {
  const a = []; blBisa_(m).forEach(function (y) { y.sz.forEach(function (s) { const n = blPakai_(m, y, s); if (n > y.sisa[s]) a.push({ y: y, s: s, n: n }); }); }); return a;
}
/** Isi satu line dalam satu kalimat; barang yang angkanya persis sama disebut bersama. */
function blRinci_(m, l) {
  const g = [];
  blBisa_(m).forEach(function (y) {
    const t = y.sz.map(function (s) { const n = blQty_(m, l, y, s); return n ? '<u>' + pdE_(s) + ' ' + pdN_(n) + '</u> ' : ""; }).join(""); if (!t) return;
    const x = g.filter(function (z) { return z.t === t; })[0]; if (x) x.n.push(blSebut_(y)); else g.push({ t: t, n: [blSebut_(y)] });
  });
  return g.length ? g.map(function (x) { return '<span><b>' + pdE_(x.n.join(" dan ")) + '</b> ' + x.t + '</span>'; }).join("") : '<span>belum diisi</span>';
}
/** Kode di data-bl-h -> isinya. L/R = per line, I = line kali barang, A = satu kotak otomatis, S/T = sisa per size dan per barang. Angkanya nomor urut. */
function blAngka_(m, kode) {
  const a = kode.split("."), l = m.ln[a[1]], y = m.it[a[2]], s = y && y.sz[a[3]], sisa = function (n) { return '<i class="' + (n < 0 ? "pd-mrh" : n ? "" : "bl-nol") + '">' + pdN_(n) + '</i>'; };
  switch (a[0]) {
    case "tot": return pdN_(blTotal_(m));
    case "sis": return sisa(blSiap_(m) - blTotal_(m));
    case "L": return pdN_(blQtyLine_(m, l));
    case "R": return blRinci_(m, l);
    case "I": return pdN_(blQtyBarang_(m, l, y));
    case "A": return pdN_(blQty_(m, l, y, s));
    case "B": return "sisa " + pdN_(Math.max(0, y.sisa[s] - blLain_(m, l, y, s)));
    case "S": return sisa(y.sisa[s] - blPakai_(m, y, s));
    case "T": return sisa(y.n - fpJumlah_(m.ln, function (x) { return blQtyBarang_(m, x, y); }));
    case "smp": return blSampelHtml_(m);
  }
  return "";
}
function blH_(kode, kls) { return '<span data-bl-h="' + kode + '"' + (kls ? ' class="' + kls + '"' : "") + '></span>'; }
/** Femri menemukan ini sendiri di data: Tim Sampel dapat bagian di semua order yang diperiksa, dan baru ketahuan kalau potongannya sudah habis. */
function blSampelHtml_(m) {
  const s = blSampel_(m), id = s && pdT_(s.idLine); if (!s || !blTotal_(m) || blTotal_(m) !== blSiap_(m) || m.ln.some(function (l) { return l.id === id; })) return "";
  if ((m.d.perLine || []).some(function (l) { return pdT_(l.idLine) === id && Number(l.qty) > 0; })) return "";
  return '<span class="pd-kun">Potongannya habis, padahal ' + pdE_(s.namaLine) + ' belum dapat bagian.</span> ' + fpTaut_("Beri " + pdE_(s.namaLine), "blTambah", id);
}

/* ---------- rupa ---------- */

function blPilTgl_(x, aksi, v, sebut) {
  return '<div aria-label="' + pdE_(sebut) + '" class="pd-seg" role="group">' + [["0", "Hari ini"], ["1", "Kemarin"], ["x", "Tanggal lain"]].map(function (t) {
    return '<button aria-pressed="' + (x.tgl === t[0]) + '" data-pd="' + aksi + '" data-v="' + pdE_(v + t[0]) + '" id="bl-t-' + pdE_(v + t[0]) + '" type="button">' + t[1] + '</button>';
  }).join("") + '</div>' + (x.tgl === "x" ? '<input aria-label="' + pdE_(sebut) + '" class="bl-tgi" data-bl="' + pdE_(v) + 'tl" id="bl-d-' + pdE_(v) + '" type="date" value="' + pdE_(x.tl) + '">' : "");
}
function blSpk_(m, idLine, idBatch, nama) {
  return '<a class="fp-tt" href="/p/cetak.html?jenis=spk&amp;id=' + encodeURIComponent(m.po) + '&amp;line=' + encodeURIComponent(idLine) + '&amp;batch=' + encodeURIComponent(idBatch) + '" rel="noopener" target="_blank">SPK<span class="pd-sr"> ' + pdE_(nama) + '</span></a>';
}
/** Yang perlu dibaca sebelum mengisi: isian yang dilanjutkan, dan dari mana angka "siap dibagi"-nya. */
function blCatatan_(m) {
  const dari = m.it.filter(function (y) { return y.belum; }), order = m.j !== "pindah" && m.d.sumberDasar !== "cutting", potong = pdBoleh_("cutting") ? " " + fpTaut_("Catat hasil potong", "ke", "cutting|" + m.po) : "";
  return (m.pulih ? '<div class="pd-galat pd-pulih"><span><b>Melanjutkan isian yang tadi.</b> Ini belum tersimpan.</span>' + pdTombol_("Kosongkan", m.j === "klien" ? "klKosong" : "blKosong", "", "pd-kc") + '</div>' : "") +
    (order && blSiap_(m) ? '<p class="pd-cttn pd-kotak bl-ctt"><span><b>Hasil potongnya belum dicatat.</b> Angka di sini masih jumlah order.' + potong + '</span></p>'
      : dari.length ? '<p class="pd-cttn pd-kotak bl-ctt"><span><b>' + pdE_(dari.map(blSebut_).join(", ")) + ' belum dicatat dipotong.</b> Angkanya masih jumlah order.' + potong + '</span></p>' : "");
}
/** Serahan yang sudah tercatat. Yang belum diterima line bisa dibatalkan dari sini; yang sudah, lewat pengembalian potongan. */
function blSudah_(m) {
  const a = [], keluar = fpJumlah_(m.it, function (y) { const k = y.b.keluar || {}; return fpJumlah_(Object.keys(k), function (s) { return k[s]; }); });
  (m.d.perLine || []).forEach(function (l) { (l.batch || []).forEach(function (b) { a.push({ l: l, b: b, tunggu: (l.menunggu || []).indexOf(b.idBatch) !== -1, balik: b.jenis === "pengembalian" }); }); });
  if (!a.length && !keluar) return "";
  const lines = (m.d.perLine || []).filter(function (l) { return Number(l.qty) > 0; }), klien = klSurat_(m.d);   // null = gs lama: tinggal jumlahnya
  return '<div class="fp-wr"><button aria-expanded="' + m.sdh + '" class="bl-sdh" data-pd="blSdh" id="bl-sdh" type="button"><span>' + (a.length ? 'Sudah dibagi <b>' + pdN_(fpJumlah_(lines, function (l) { return l.qty; })) + '</b> pcs ke ' + lines.length + ' line' : "") +
    (keluar ? (a.length ? ', diambil klien <b>' : 'Sudah diambil klien <b>') + pdN_(keluar) + '</b> pcs' : "") + '</span>' + pdIkon_("bawah", 16) + '</button>' +
    (m.sdh ? a.map(function (x) {
      const nama = pdT_(x.l.namaLine) || pdT_(x.l.idLine), st = x.b.pindahKe ? "dipindahkan ke " + pdE_(x.b.pindahKe) : x.balik ? "potongan dikembalikan" : (x.b.pindahDari ? "pindahan dari " + pdE_(x.b.pindahDari) + ", " : "") + (x.tunggu ? "belum diterima line" : "sudah diterima line");
      return '<div class="fp-brs"><span><b>' + pdE_(nama) + '</b><small>' + pdE_(pdTgl_(x.b.tanggalSerahIso) || "tanpa tanggal") + ', ' + st + '</small></span><span class="bl-akh"><b class="pd-num">' + pdN_(x.b.qty) + '</b>' +
        (x.balik ? "" : blSpk_(m, pdT_(x.l.idLine), x.b.idBatch, nama)) + (x.tunggu && pdBoleh_("bagi") ? fpTaut_("Batalkan", "blBatalkan", x.b.idBatch, nama) : "") + '</span></div>';
    }).join("") + (klien && klien.length ? klBaris_(klien) : keluar ? '<div class="fp-brs"><span><b>Diambil klien</b></span><b class="pd-num">' + pdN_(keluar) + '</b></div>' : "") : "") + '</div>';
}
function blPilihLine_(m) {
  const ada = m.ln.map(function (l) { return l.id; }), a = (m.d.daftarLine || []).filter(function (l) { return ada.indexOf(pdT_(l.idLine)) === -1; });
  return fpBlok_(m.ln.length ? "Tambah line" : m.j === "pindah" ? "Pindah ke line mana?" : "Siapa saja yang dapat bagian?", "", a.length ? '<div class="bl-lns">' + a.map(function (l) {
    const id = pdT_(l.idLine), p = blPegang_(id);
    return '<button aria-pressed="' + (m.mau.indexOf(id) !== -1) + '" data-pd="blMau" data-v="' + pdE_(id) + '" id="bl-m-' + pdE_(id) + '" type="button"><b>' + pdE_(l.namaLine || id) + '</b>' + (p === null ? "" : '<small>' + (p ? "pegang " + pdN_(p) + " pcs" : "kosong") + '</small>') + '</button>';
  }).join("") + '</div>' : '<p class="pd-lun bl-ksg">Semua line sudah dipilih.</p>');
}
function blLainHtml_(m, l) {
  const v = pdE_(l.id) + "|", sebut = function (t) { return ' aria-label="' + t + ' ' + pdE_(blNama_(m, l.id)) + '"'; };
  if (!l.lain) return fpTaut_("Tambah target selesai, penerima, atau catatan", "blLain", l.id);
  return '<div class="bl-lain"><label class="pd-fl"><span>Target selesai</span><input data-bl="' + v + 'target" id="bl-x1-' + pdE_(l.id) + '"' + sebut("Target selesai") + ' type="date" value="' + pdE_(l.target) + '"></label>' +
    '<label class="pd-fl"><span>Penerima</span><input autocomplete="off" data-bl="' + v + 'penerima" id="bl-x2-' + pdE_(l.id) + '"' + sebut("Penerima") + ' maxlength="80" placeholder="Boleh kosong" type="text" value="' + pdE_(l.penerima) + '"></label>' +
    '<label class="pd-fl bl-pjg"><span>Catatan</span><input autocomplete="off" data-bl="' + v + 'catatan" id="bl-x3-' + pdE_(l.id) + '"' + sebut("Catatan") + ' maxlength="300" placeholder="Ikut tercetak di SPK" type="text" value="' + pdE_(l.catatan) + '"></label></div>';
}
/** HP, dan laptop kalau size-nya lebih dari delapan: satu kartu lipat per line. */
function blKartuLine_(m) {
  return m.ln.map(function (l, n) {
    const id = pdE_(l.id), isi = !l.buka ? "" : '<label class="bl-cek"><input data-pd="blSisa" data-v="' + id + '" id="bl-s-' + id + '" type="checkbox"' + (l.auto ? " checked" : "") + '><span>Sisanya untuk line ini</span></label>' +
      (l.auto ? "" : m.it.map(function (y, i) {
        return y.n ? '<div class="bl-brg' + (y.sz.length === 6 && y.sz.every(function (s) { return y.sisa[s] < 1000; }) ? " bl-6" : "") + '"><div class="bl-brgh"><b>' + blNamaBarang_(y) + '</b>' + (y.sm < 0 ? "" : fpTaut_("Samakan dengan " + pdE_(m.it[y.sm].nama), "blSama", l.id + "|" + i)) + '</div>' +
          fpKisi_(l.id + "|" + y.k, y.sz.map(function (s) { return { s: s }; }), m.isi, blNama_(m, l.id) + ", " + blSebut_(y), function (z) { return blH_("B." + n + "." + i + "." + y.sz.indexOf(z.s)); }) + '</div>' : "";
      }).join("")) +
      (m.j === "pindah" ? "" : '<div class="bl-atr">' + (l.tgl || l.tb ? blPilTgl_(l.tgl ? l : m, "blTglL", l.id + "|", "Tanggal serah " + blNama_(m, l.id)) : '<span>Diserahkan ' + blTglTeks_(blIso_(m)) + '</span>' + fpTaut_("Beda tanggal", "blTglB", l.id, blNama_(m, l.id))) + '</div>') +
      '<div class="bl-atr">' + blLainHtml_(m, l) + '</div><div class="bl-atr bl-hps">' + fpTaut_("Keluarkan line ini", "blKeluar", l.id, blNama_(m, l.id)) + '</div>';
    return '<div class="fp-wr bl-ln' + (l.buka ? l.auto ? " bl-bk" : " bl-bk bl-isi" : "") + '"><button aria-expanded="' + !!l.buka + '" class="bl-lnh" data-pd="blLipat" data-v="' + id + '" id="bl-l-' + id + '" type="button"><b>' + pdE_(blNama_(m, l.id)) + '</b><em>' + blH_("L." + n) + ' pcs</em>' + pdIkon_("bawah", 16) + blH_("R." + n, "bl-rnc") + '</button>' + isi + '</div>';
  }).join("");
}
/** Laptop: satu tabel per barang, line ke bawah dan size ke samping. Pengatur tiap line ada di tabel pertama. */
function blTabel_(m) {
  const awal = m.it.indexOf(blBisa_(m)[0]), pindah = m.j === "pindah", asal = pindah ? pdE_(pdT_(m.d.namaLine)) : "";
  return m.it.map(function (y, i) {
    if (!y.n) return "";
    return '<div class="fp-wr"><table class="fp-tks bl-tb"><thead><tr><th><div><span>' + blNamaBarang_(y) + '</span>' + (y.sm < 0 ? "" : fpTaut_("Samakan dengan " + pdE_(m.it[y.sm].nama), "blSamaSemua", i)) + '</div></th>' + y.sz.map(function (s) { return '<th>' + pdE_(s) + '</th>'; }).join("") + '<th>Jumlah</th></tr></thead><tbody>' +
      '<tr class="bl-sp"><td>' + (pindah ? "Di " + asal : "Siap dibagi") + '</td>' + y.sz.map(function (s) { return '<td>' + pdN_(y.sisa[s]) + '</td>'; }).join("") + '<td>' + pdN_(y.n) + '</td></tr>' + m.ln.map(function (l, n) {
        const id = pdE_(l.id), nama = blNama_(m, l.id), kn = i !== awal ? "" : '<span class="bl-ken"><button aria-pressed="' + !!l.auto + '" data-pd="blSisa" data-v="' + id + '" id="bl-s-' + id + '" title="Semua sisanya untuk line ini" type="button">Sisanya<span class="pd-sr"> untuk ' + pdE_(nama) + '</span></button>' +
          '<button aria-expanded="' + !!l.tb + '" data-pd="blTglB" data-v="' + id + '" id="bl-b-' + id + '" type="button">' + (pindah ? 'Catatan<span class="pd-sr">, target selesai, dan penerima ' + pdE_(nama) + '</span>' : '<span class="pd-sr">Tanggal serah ' + pdE_(nama) + ' </span>' + blTglTeks_(blIsoLine_(m, l))) + '</button><button aria-label="Keluarkan ' + pdE_(nama) + '" class="bl-x" data-pd="blKeluar" data-v="' + id + '" type="button">' + pdIkon_("tutup", 14) + '</button></span>';
        return '<tr><td><div><b>' + pdE_(nama) + '</b>' + kn + '</div></td>' + y.sz.map(function (s, z) {
          const k = l.id + "|" + y.k + "|" + s; return '<td>' + (l.auto ? blH_("A." + n + "." + i + "." + z, "bl-au") : '<input aria-label="' + pdE_(nama + ", " + blSebut_(y) + " size " + s) + '" autocomplete="off" data-pd-qty="' + pdE_(k) + '" enterkeyhint="next" id="fp-k-' + pdE_(l.id + "|" + y.k) + '-' + z + '" inputmode="numeric" maxlength="5" placeholder="0" type="text" value="' + pdE_(m.isi[k]) + '">') + '</td>';
        }).join("") + '<td><b>' + blH_("I." + n + "." + i) + '</b></td></tr>' + (kn && l.tb ? '<tr class="bl-ttb"><td colspan="' + (y.sz.length + 2) + '">' + (pindah ? '<div>' + blLainHtml_(m, Object.assign({}, l, { lain: true })) : '<div class="bl-tglb"><span>Tanggal serah ' + pdE_(nama) + '</span>' + blPilTgl_(l.tgl ? l : m, "blTglL", l.id + "|", "Tanggal serah " + nama) + '</div><div>' + blLainHtml_(m, l)) + '</div></td></tr>' : "");
      }).join("") + '<tr class="bl-ss"><td>' + (pindah ? "Tetap di " + asal : "Sisa") + '</td>' + y.sz.map(function (s, z) { return '<td>' + blH_("S.." + i + "." + z) + '</td>'; }).join("") + '<td>' + blH_("T.." + i) + '</td></tr></tbody></table></div>';
  }).join("");
}
function blHabis_(m) {
  const a = m.it.filter(function (y) { return !y.n && y.dasar > 0; });
  return a.length && blSiap_(m) ? '<p class="pd-lun">Sudah habis dibagi: ' + pdE_(a.map(blSebut_).join(", ")) + '.</p>' : "";
}
/** Hak melihat saja: yang belum dibagi per barang, tanpa kotak isian. */
function blLihat_(m, judul) {
  return fpLihatSaja_("PPIC") + fpBlok_(judul || "Belum dibagi", '<span><b>' + pdN_(blSiap_(m)) + '</b> pcs</span>', blBisa_(m).map(function (y) { return '<div class="fp-brs"><span><b>' + blNamaBarang_(y) + '</b><small>' + pdSize_(y.sisa) + '</small></span><b class="pd-num">' + pdN_(y.n) + '</b></div>'; }).join(""));
}
function blJadiHtml_(m) {
  const J = m.jadi, semua = J.line.map(function (l) { return l.idLine + "~" + l.idBatch; }).join(",");
  return { isi: fpSelesai_(pdN_(J.total) + " pcs ke " + J.line.length + " line", J.sisa > 0 ? pdN_(J.sisa) + " pcs lagi belum dibagi. Yang sudah dibagi muncul di Siapkan potongan untuk line." : "Semua potongannya sudah dibagi. Berikutnya muncul di Siapkan potongan untuk line.", J.sisa > 0 ? pdTombol_("Bagi sisanya", "blLagi", m.po) : "") +
      (J.beda ? '<p class="pd-cttn pd-kotak bl-ctt"><span><b>Yang tersimpan adalah kiriman yang pertama.</b> Perubahan sesudahnya tidak ikut, jadi cocokkan dengan daftar ini.</span></p>' : "") +
      '<div class="fp-wr">' + J.line.map(function (l) { return '<div class="fp-brs"><span><b>' + pdE_(l.namaLine) + '</b><small>diserahkan ' + pdE_(pdTgl_(l.tanggalSerah)) + '</small></span><span class="bl-akh"><b class="pd-num">' + pdN_(l.totalQty) + ' pcs</b>' + blSpk_(m, l.idLine, l.idBatch, l.namaLine) + '</span></div>'; }).join("") + '</div>',
    kaki: '<a class="pd-btn" href="/p/cetak.html?jenis=spk&amp;id=' + encodeURIComponent(m.po) + '&amp;semua=' + encodeURIComponent(semua) + '" rel="noopener" target="_blank">' + (J.line.length > 1 ? "Cetak semua SPK" : "Cetak SPK") + '</a>' + pdTombol_("Selesai", "tutup", "", "pd-ut") };
}
function blKartu_(m) {
  const n = pdNamaPO_(pdPO_(m.po), m.po), g = { judul: "Bagi potongan ke line", siapa: pdE_(n.nama) + ' &#183; ' + fpNoPO_(m.po, n.nama), bd: "pd-form", kls: "bl-md", kakiKls: "fp-kaki" }, isi = function (h, o) { return Object.assign(g, { isi: h }, o || {}); };
  if (m.jadi) return isi("", blJadiHtml_(m));
  if (!m.d) return isi(m.galat ? pdUlangHtml_(m.galat, "blUlang", "") : spMuatHtml_("Memuat potongan..."), { kakiKls: "" });
  const siap = blSiap_(m), atas = blCatatan_(m) + (m.galat ? pdUlangHtml_(m.galat, "blUlang", "") : "");
  if (!siap) return isi(atas + pdKosong_(m.it.length ? "Tidak ada yang perlu dibagi" : "Order ini belum punya rincian warna", m.it.length ? "Semua potongan order ini sudah dibagi ke line" + ((m.d.riwayatKeluar || []).length ? " atau diambil klien" : "") + ((m.d.baris || []).some(function (b) { return b.tidakJadi; }) ? ", selain yang tidak bisa dijahit." : ".") : "Lengkapi warna dan size-nya lewat Edit PO.") + blSudah_(m), { kaki: pdTombol_("Tutup", "tutup", "") });
  if (!pdBoleh_("bagi")) return isi(atas + blLihat_(m) + blSudah_(m), { kaki: pdTombol_("Tutup", "tutup", "") });
  if (m.pilih) return isi(atas + '<div class="kl-at"><p class="pd-lun bl-info">Siap dibagi <b>' + pdN_(siap) + '</b> pcs.</p>' + (pdBoleh_("keluar") ? pdTombol_("Diambil klien", "klBuka", m.po, "pd-kc") : "") + '</div>' + blSudah_(m) + blPilihLine_(m),
    { kaki: (m.ln.length ? pdTombol_("Kembali", "blBatalPilih", "") : "") + fpBtn_(m.mau.length ? "Isi jumlah " + m.mau.length + " line" : "Pilih line dulu", "blLanjut", "", "pd-ut", !m.mau.length) });
  const L = pdLebar_() && blBisa_(m).every(function (y) { return y.sz.length <= BL_KOLOM_MAKS; }), tambah = pdTombol_(pdIkon_("tambah", 16) + "Tambah line", "blPilih", "", L ? "" : "bl-pjg");
  const tgl = '<div class="bl-tgb"><span class="pd-lbl">Tanggal serah' + (m.ln.length > 1 ? " semua line" : "") + '</span>' + blPilTgl_(m, "blTgl", "", "Tanggal serah semua line") + '</div>';
  return isi(atas + (L ? blTabel_(m) + blHabis_(m) + '<div class="bl-kkb">' + tgl + tambah + '</div>'
    : '<div class="fp-sel3"><div>Siap dibagi<b>' + pdN_(siap) + '</b></div><div>Dibagikan' + blH_("tot", "bl-bsr") + '</div><div>Sisa' + blH_("sis", "bl-bsr") + '</div></div>' + blKartuLine_(m) + blHabis_(m) + tambah + tgl) + '<p class="bl-smp" data-bl-h="smp"></p>',
    { kls: "bl-md" + (L ? " bl-lebar" : ""), kakiKls: "fp-tot", kaki: (L ? '<div>Dibagikan ' + blH_("tot", "bl-bsr") + '</div><div>Sisa ' + blH_("sis", "bl-bsr") + '</div>' : '<div>Sisa<br>' + blH_("sis", "bl-bsr") + ' pcs</div>') + pdTombolUtama_(m, "Simpan " + m.ln.length + " line", "blSimpan") });
}
function blHitung_(m) {
  if (!m.d || m.jadi || m.pilih || !blSiap_(m)) return;
  document.querySelectorAll("#pd-ml [data-bl-h]").forEach(function (x) { const t = blAngka_(m, x.getAttribute("data-bl-h")); if (x.__bl !== t) { x.innerHTML = t; x.__bl = t; } });
  const a = []; blLebih_(m).forEach(function (x) { m.ln.forEach(function (l) { a.push(l.id + "|" + x.y.k + "|" + x.s); }); });
  fpMerah_(a); blDrafSimpan_(m);
}

/* ---------- membuka, memuat, draf ---------- */

/** Satu kartu yang sedang diisi: per order, dan untuk pindahan per line asalnya. Dipakai FP_DRAF; kunci drafnya diturunkan dari sini. */
function blSimpul_(m) { return m.j === "pindah" ? "pindah|" + m.po + "|" + m.asal : "bagi|" + m.po; }
function blKunciDraf_(m) { return "fp_draf_" + blSimpul_(m).replace("|", "_"); }
/** Yang sudah diketik bertahan walau HP menutup tabnya sendiri. Kunci kirimnya ikut: simpan yang jawabannya hilang tetap dikenali server. */
function blDrafSimpan_(m) {
  const isi = {}; Object.keys(m.isi).forEach(function (k) { if (pdT_(m.isi[k]) !== "") isi[k] = m.isi[k]; });
  try { if (m.ln.length && (Object.keys(isi).length || m.ln.some(function (l) { return l.auto; }))) sessionStorage.setItem(blKunciDraf_(m), JSON.stringify({ t: Date.now(), isi: isi, ln: m.ln, tgl: m.tgl, tl: m.tl, kd: m.kd, sudah: m.sudah, pp: m.pp, kunci: m.kunci })); else sessionStorage.removeItem(blKunciDraf_(m)); } catch (e) { /* mode privat: draf hanya di memori */ }
}
function blDrafPulih_(m) {
  let d = null; try { d = JSON.parse(sessionStorage.getItem(blKunciDraf_(m)) || "null"); } catch (e) { /* rusak = tidak ada */ }
  if (!d || !d.isi || !Array.isArray(d.ln) || !d.ln.length || !d.kunci || !d.t || Date.now() - d.t > SP_DRAFT_UMUR_MS) return;
  m.isi = d.isi; m.ln = d.ln; m.tgl = d.tgl; m.tl = d.tl; m.kd = d.kd || ""; m.sudah = d.sudah || ""; m.pp = d.pp && typeof d.pp === "object" ? d.pp : {}; m.kunci = d.kunci; m.pilih = false; m.pulih = m.kotor = true;
}
function blBaru_(po) { return { j: "bagi", po: po, d: null, it: [], ln: [], pilih: true, mau: [], tgl: "0", tl: "", kd: "", sudah: "", pp: {}, isi: {}, kunci: rjdKunciKirimBaru_(), jalan: false, galat: "", sibuk: "", gantung: false, kotor: false, pulih: false, sdh: false, jadi: null, urut: 0 }; }
function blLineBaru_(m, id, buka) { return { id: id, nama: blNama_(m, id), buka: buka, auto: false, tgl: "", tl: "", tb: false, lain: false, target: "", penerima: "", catatan: "" }; }
function blBuka_(po) { blBukaKartu_(blBaru_(po)); }
function blBukaKartu_(baru) {
  const k = blSimpul_(baru), l = FP_DRAF[k];
  if (l && !l.jadi && (l.sibuk || l.gantung)) { if (l.gantung) l.pesan = { t: FP_PUTUS_JARING, galat: true }; pdMlBuka_(l); return; }   // jawabannya belum pasti: isian yang sama dikirim lagi dengan kunci yang sama
  let m = l && !l.jadi && l.kotor && l.ln.length ? l : null;
  if (m) { m.pesan = null; m.mau = []; m.pilih = false; m.pulih = true; } else { m = FP_DRAF[k] = baru; blDrafPulih_(m); }
  pdMlBuka_(m); blMuat_(m); pdMuatSumber_("bagi", false, PD_SEGAR_MS);   // yang kedua untuk "pegang N pcs" di pilihan line; kartunya tidak menunggunya
}
function blGambar_(m, id) { if (PD_ML === m) fpGambar_(id); }
/** Sisa yang segar. Kartu yang sudah tampil tetap bisa diisi selama ini; kalau ada isian yang potongannya keburu dibagi orang lain, itu disebut. */
function blMuat_(m) {
  const urut = ++m.urut; m.jalan = true; m.galat = "";
  (m.j === "pindah" ? pdBaca_("getPotonganDiLine", { idPurchaseOrder: m.po, idLine: m.asal }) : pdBaca_("getPOUntukDistribusi", { idPurchaseOrder: m.po })).then(function (d) {
    if (m.urut !== urut || m.jadi) return false;
    m.d = d; m.it = blBarang_(d); return true;
  }, function (e) { if (m.urut !== urut || m.jadi) return false; m.galat = spPesanGalat_(e, "Potongan order ini"); return true; }).then(function (kini) {
    if (!kini) return;
    m.jalan = false; if (!m.galat) blTiba_(m);
    if (PD_ML === m && !m.sibuk) pdMlGambar_(false, true);
  });
}
function blTiba_(m) {
  const ada = {}, aktif = (m.d.daftarLine || []).map(function (l) { return pdT_(l.idLine); }), hilang = m.ln.filter(function (l) { return aktif.indexOf(l.id) === -1; });
  m.it.forEach(function (y) { y.sz.forEach(function (s) { ada[y.k + "|" + s] = true; }); });
  const buang = Object.keys(m.isi).filter(function (k) { return !ada[k.slice(k.indexOf("|") + 1)]; }), n = fpJumlah_(buang, function (k) { return fpAngka_(m, k); });
  buang.forEach(function (k) { delete m.isi[k]; });
  if (hilang.length) m.ln = m.ln.filter(function (l) { return hilang.indexOf(l) === -1; });
  if (!m.ln.length) m.pilih = true;
  if (!m.pesan && (n || hilang.length)) m.pesan = { t: hilang.length ? hilang.map(function (l) { return l.nama || l.id; }).join(", ") + " sudah tidak aktif, jadi dikeluarkan dari isian ini." : pdN_(n) + " pcs dari isianmu dikeluarkan: potongannya sudah " + (m.j === "pindah" ? "disetor atau dipindahkan" : "habis dibagi") + " sejak tadi.", galat: true };
}

/* ---------- mengisi dan menyimpan ---------- */

function blAktif_() { const m = PD_ML; return m && (m.j === "bagi" || m.j === "pindah") && m.d && !m.sibuk && !m.jadi ? m : null; }
function blDi_(m, id) { return m.ln.filter(function (l) { return l.id === id; })[0]; }
/** Satu ketukan yang mengubah kartu. f mengembalikan id kotak yang mendapat kursor. lihat = tidak mengubah isian. */
function blUbah_(f, lihat) { return function (v) { const m = blAktif_(); if (!m) return; m.pesan = null; if (!lihat) m.kotor = true; fpGambar_(f(m, v)); }; }
function blTolak_(m, t, id) { m.pesan = { t: t, galat: true }; fpGambar_(id); }
function blBukaLine_(m, l) { m.ln.forEach(function (x) { x.buka = x === l; x.tb = x === l && (x.tb || x.tgl === "x"); }); }
function blSama_(m, l, i) { const y = m.it[i], a = m.it[y.sm]; if (l.auto) return; y.sz.forEach(function (s) { const k = l.id + "|" + a.k + "|" + s; if (a.sz.indexOf(s) !== -1) m.isi[l.id + "|" + y.k + "|" + s] = pdT_(m.isi[k]); }); }

/** -> { t: pesan, l: line yang perlu dibuka } | null */
function blSalah_(m) {
  const x = blLebih_(m)[0]; if (x) return { t: blSebut_(x.y) + " " + x.s + ": dibagikan " + pdN_(x.n) + ", siapnya " + pdN_(x.y.sisa[x.s]) + "." };
  const k = m.ln.filter(function (l) { return !blQtyLine_(m, l); })[0]; if (k) return { t: blNama_(m, k.id) + (k.auto ? " tidak kebagian: sisanya sudah habis." : " belum diisi."), l: k };
  if (!blIso_(m) && m.ln.some(function (l) { return !l.tgl; })) return { t: "Pilih dulu tanggal serahnya.", id: "bl-d-" };
  const t = m.ln.filter(function (l) { return !blIsoLine_(m, l); })[0]; return t ? { t: "Pilih dulu tanggal serah " + blNama_(m, t.id) + ".", l: t } : null;
}
function blSimpan_() {
  const m = blAktif_(); if (!m || m.pilih) return;
  if (!pdBoleh_("bagi")) return blTolak_(m, "Pembagian potongan diisi bagian PPIC.");
  const x = m.gantung ? null : blSalah_(m); if (x) { if (x.l) { blBukaLine_(m, x.l); if (/tanggal/.test(x.t)) x.l.tb = true; } return blTolak_(m, x.t, x.id || (x.l ? "bl-l-" + x.l.id : "")); }
  if (!pdSesi_()) return;
  const sisa = blSiap_(m) - blTotal_(m);
  blKirim_(m, "simpanDistribusiBanyak", {}, "Pembagian belum tersimpan", function (h) {
    const total = Number(h.totalQty) || 0, line = h.line || [];
    return { line: line, total: total, beda: !!h.beda, sisa: h.beda ? 0 : sisa, kabar: pdN_(total) + " pcs dibagi ke " + line.length + " line." };
  });
}
/**
 * Mengirim isian kartu ini, sekali untuk semua line. isi = medan tambahan payload; jadi(h) = isi halaman selesai, `kabar`-nya disebut kalau kartunya sudah
 * ditutup sebelum jawabannya tiba. Jawaban yang tidak sampai: isiannya tetap, dan dikirim lagi dengan kunci yang sama.
 * tanya(jawaban) = server bertanya sebelum menulis (pindahan kembar, 30 Des 2026). true = kartunya sudah dibuka; sisanya tidak dibaca ulang selama itu,
 * supaya isian yang sedang ditanyakan tidak dikeluarkan dari bawah kartunya.
 */
function blKirim_(m, aksi, isi, judulGagal, jadi, tanya) {
  const line = m.ln.map(function (l) {
    return { idLine: l.id, tanggalSerah: blIsoLine_(m, l), targetSelesai: l.target, diterimaOleh: pdT_(l.penerima), catatan: pdT_(l.catatan), baris: blBisa_(m).map(function (y) {
      const q = {}; y.sz.forEach(function (s) { const n = blQty_(m, l, y, s); if (n) q[s] = n; });
      return { brand: y.b.brand, artikel: y.b.artikel, style: y.b.style, warna: y.b.warna, sizeQty: q };
    }).filter(function (b) { return Object.keys(b.sizeQty).length; }) };
  });
  blDrafSimpan_(m); m.urut++; m.jalan = false;   // sisa yang dibaca sebelum ini sudah basi begitu pembagiannya tersimpan
  m.sibuk = "Menyimpan..."; pdMlPesan_(""); pdMlGambar_();
  pdKirim_(aksi, Object.assign({ idPermintaan: m.kunci, idPurchaseOrder: m.po, line: line }, isi)).then(function (r) {
    m.sibuk = "";
    if (!r.h) { m.gantung = !!r.putus; pdMlGagal_(m, judulGagal, r.putus ? FP_PUTUS_JARING : pdT_(r.teks).replace(/ -- /g, ", ")); if (!r.putus && !(PD_ML === m && tanya && tanya(r.jawab || {}))) blMuat_(m); return; }
    m.gantung = false; m.pesan = null; m.kotor = false; m.jadi = jadi(r.h);
    delete FP_DRAF[blSimpul_(m)]; try { sessionStorage.removeItem(blKunciDraf_(m)); } catch (e) { /* mode privat */ }
    blTersimpan_(m.po);
    if (PD_ML === m) pdMlGambar_(true); else pdKabar_(m.jadi.kabar);
  });
}
/** Daftar pekerjaan, rincian order, dan form lama kalau sedang tampak: semuanya dibaca ulang. */
function blTersimpan_(po) {
  spSesudahTulis_("distribusi"); pdSesudah_(PD_TURUNAN.bagi);
  if (window.SP_TAB === "bagi" && window.SP_PO_AKTIF === po) spMuatDistribusi();
}
function blBatalkan_(idBatch) {
  const m = blAktif_(); let l = null, b = null; if (!m || !pdBoleh_("bagi")) return;
  (m.d.perLine || []).forEach(function (x) { (x.batch || []).forEach(function (y) { if (y.idBatch === idBatch && (x.menunggu || []).indexOf(idBatch) !== -1) { l = x; b = y; } }); });
  if (b) blTanyaBatal_({ po: m.po, id: idBatch, nama: pdT_(l.namaLine), n: b.qty, iso: b.tanggalSerahIso, dari: pdT_(b.pindahDari) }, function () { if (!m.jadi) blMuat_(m); });
}
/** Membatalkan satu serahan atau satu pemindahan (x.dari = nama line asalnya). ulang() dipanggil begitu server menjawab, juga kalau jawabannya tidak sampai. */
function blTanyaBatal_(x, ulang) {
  if (!pdSesi_()) return; const apa = x.dari ? "pemindahan" : "pembagian";
  rjdKartu_({ id: "bl-batal", judul: "Batalkan " + apa, siapa: "<b>" + (x.dari ? pdE_(x.dari) + " ke " : "") + pdE_(x.nama) + "</b> &#183; " + pdN_(x.n) + " pcs, " + (x.dari ? "dipindahkan " : "diserahkan ") + pdE_(pdTgl_(x.iso)),
    ket: (x.dari ? "Semua warna di pemindahan ini dibatalkan, dan potongannya kembali jadi jatah " + pdE_(x.dari) + "." : "Semua warna di serahan ini dibatalkan, dan potongannya siap dibagi lagi.") + " Barisnya tidak dihapus, hanya ditandai batal.",
    isian: [{ nama: "alasan", label: "Alasan pembatalan", maks: 300 }], tombol: "Batalkan " + apa, bahaya: true, diLuar: function (t) { if (t) pdKabarTetap_("Belum dibatalkan", t); },
    kirim: function (n) {
      return pdKirim_("batalkanDistribusiBatch", { idBatch: x.id, alasan: pdT_(n.alasan) }).then(function (r) {
        ulang();
        if (!r.h) return r.putus ? "Jawaban server tidak sampai, jadi belum pasti dibatalkan. Daftarnya sedang dimuat ulang: lihat di sana." : r.teks;
        blTersimpan_(x.po); pdKabar_((x.dari ? "Pemindahan " : "Pembagian ") + pdN_(x.n) + " pcs ke " + x.nama + " dibatalkan.");
        return true;
      });
    } });
}

/* ============================================================
 * POTONGAN DIAMBIL KLIEN (17 Des 2026; Femri memilih opsi A dari dua pratinjau; butuh gs @533)
 * ============================================================
 * Tombol kecil di sebelah "Siap dibagi" membuka kartunya sendiri (PD_KARTU.klien). Menggantikan form Potongan Keluar (fase Loading); form itu tetap ada
 * sebagai cadangan kalau berkas ini gagal dimuat, dan tidak lagi ditawarkan di menu mana pun selama kartu ini ada.
 * Kolam potongannya SAMA dengan pembagian ke line, jadi datanya dari rute yang sama (getPOUntukDistribusi: `sisa` dan `riwayatKeluar`) dan sisanya
 * diperiksa server di dalam kunci yang sama. Barang, tanggal, dan pemuatnya memakai bl*_ di atas.
 *
 * Keadaan kartu (m): po, d, it, isi ("KL|kunci barang|size" -> teks), jenis ("set" atau "panel"), panel, oleh, perlu, catatan, lain (kotak catatan
 * terbuka), tgl dan tl, sdh (daftar yang sudah diambil terbuka), kunci, gantung, jadi { n, sj, oleh, iso, sisa, beda }.
 * Hak: tab "keluar" = bagian ppic, sama dengan "bagi" (keputusan v151: melepas potongan ke klien adalah keputusan). Yang lain hanya melihat. */

function klTotal_(m) { return fpJumlah_(blBisa_(m), function (y) { return fpJumlah_(y.sz, function (s) { return fpAngka_(m, "KL|" + y.k + "|" + s); }); }); }
function klLebih_(m) {
  const a = []; blBisa_(m).forEach(function (y) { y.sz.forEach(function (s) { const n = fpAngka_(m, "KL|" + y.k + "|" + s); if (n > y.sisa[s]) a.push({ y: y, s: s, n: n }); }); }); return a;
}
/** Catatan yang diambil klien, satu isi per surat jalan. null = servernya belum mengirim catatannya (gs lama). */
function klSurat_(d) {
  if (!d || !Array.isArray(d.riwayatKeluar)) return null;
  const a = [], ada = {};
  d.riwayatKeluar.forEach(function (x) {
    const sj = pdT_(x.noSuratJalan), k = sj || pdT_(x.idKeluar); let g = ada[k];
    if (!g) a.push(g = ada[k] = { sj: sj, iso: pdT_(x.tanggal), oleh: pdT_(x.diambilOleh), perlu: pdT_(x.keperluan), panel: x.jenisKeluar === "Panel" ? pdT_(x.komponen) || "panel" : "", n: 0 });
    g.n += Number(x.totalQty) || 0;
  });
  return a;
}
function klCetak_(sj, kls, isi) { return '<a class="' + kls + '" href="/p/cetak.html?jenis=sjpotongan&amp;id=' + encodeURIComponent(sj) + '" rel="noopener" target="_blank">' + isi + '</a>'; }
function klBaris_(a) {
  return a.map(function (x) {
    return '<div class="fp-brs kl-brs"><span><b>Diambil klien</b><small>' + pdE_([pdTgl_(x.iso) || "tanpa tanggal", x.oleh, x.panel ? "hanya " + x.panel : "", x.perlu].filter(Boolean).join(", ")) + '</small></span><span class="bl-akh"><b class="pd-num">' + pdN_(x.n) + '</b>' +
      (x.sj ? klCetak_(x.sj, "fp-tt", 'Surat jalan<span class="pd-sr"> ' + pdE_(x.sj) + '</span>') + (pdBoleh_("keluar") ? fpTaut_("Batalkan", "klBatal", x.sj, "surat jalan " + x.sj) : "") : "") + '</span></div>';
  }).join("");
}
function klSudah_(m, buka) {
  const a = klSurat_(m.d) || []; if (!a.length) return "";
  return '<div class="fp-wr"><button aria-expanded="' + buka + '" class="bl-sdh" data-pd="klSdh" id="kl-sdh" type="button"><span>Sudah diambil klien <b>' + pdN_(fpJumlah_(a, function (x) { return x.n; })) + '</b> pcs</span>' + pdIkon_("bawah", 16) + '</button>' + (buka ? klBaris_(a) : "") + '</div>';
}
function klIsian_(m, medan, label, contoh, maks) {
  return '<label class="pd-fl"><span>' + label + '</span><input autocomplete="off" data-bl="' + medan + '" id="kl-' + medan + '" maxlength="' + maks + '" placeholder="' + contoh + '" type="text" value="' + pdE_(m[medan]) + '"></label>';
}
function klKartu_(m) {
  const n = pdNamaPO_(pdPO_(m.po), m.po), g = { judul: "Potongan diambil klien", siapa: pdE_(n.nama) + ' &#183; ' + fpNoPO_(m.po, n.nama), bd: "pd-form", kls: "bl-md", kakiKls: "fp-kaki" }, isi = function (h, o) { return Object.assign(g, { isi: h }, o || {}); };
  if (m.jadi) {
    const J = m.jadi;
    return isi(fpSelesai_(pdN_(J.n) + " pcs diambil klien", J.beda ? "" : J.sisa > 0 ? pdN_(J.sisa) + " pcs lagi bisa dibagi ke line." : "Tidak ada lagi yang tersisa untuk dibagi ke line.", J.sisa > 0 ? pdTombol_("Kembali bagi ke line", "blBuka", m.po) : "") +
      (J.beda ? '<p class="pd-cttn pd-kotak bl-ctt"><span><b>Yang tersimpan adalah kiriman yang pertama.</b> Perubahan sesudahnya tidak ikut, jadi cocokkan dengan surat jalannya.</span></p>' : "") +
      '<div class="fp-wr"><div class="fp-brs"><span><b>' + pdE_(J.sj) + '</b><small>' + pdE_("diambil " + J.oleh + (J.iso ? ", " + pdTgl_(J.iso) : "")) + '</small></span><b class="pd-num">' + pdN_(J.n) + ' pcs</b></div></div>',
      { kaki: klCetak_(J.sj, "pd-btn", "Cetak surat jalan") + pdTombol_("Selesai", "tutup", "", "pd-ut") });
  }
  if (!m.d) return isi(m.galat ? pdUlangHtml_(m.galat, "blUlang", "") : spMuatHtml_("Memuat potongan..."), { kakiKls: "" });
  const siap = blSiap_(m), atas = blCatatan_(m) + (m.galat ? pdUlangHtml_(m.galat, "blUlang", "") : ""), tutup = { kaki: pdTombol_("Tutup", "tutup", "") };
  if (!siap) return isi(atas + pdKosong_(m.it.length ? "Tidak ada yang bisa diambil" : "Order ini belum punya rincian warna", m.it.length ? "Semua potongannya sudah dibagi ke line atau sudah diambil. Yang masih dipegang line dikembalikan dulu lewat setoran." : "Lengkapi warna dan size-nya lewat Edit PO.") + klSudah_(m, !m.sdh), tutup);
  if (!pdBoleh_("keluar")) return isi(atas + blLihat_(m, "Bisa diambil") + klSudah_(m, !m.sdh), tutup);
  const jenis = '<div aria-label="Yang diambil" class="pd-seg" role="group">' + [["set", "Set lengkap", "mau dijahit sendiri"], ["panel", "Panel saja", "badan depan, lengan"]].map(function (t) {
    return '<button aria-pressed="' + (m.jenis === t[0]) + '" data-pd="klJenis" data-v="' + t[0] + '" id="kl-j-' + t[0] + '" type="button">' + t[1] + '<small>' + t[2] + '</small></button>';
  }).join("") + '</div>';
  return isi(atas + '<p class="pd-cttn pd-kotak">Tidak kembali jadi baju di sini, jadi yang bisa dibagi dan dikirim ikut berkurang.</p>' + klSudah_(m, m.sdh) + '<div><span class="pd-lbl">Yang diambil</span>' + jenis + '</div>' +
    (m.jenis === "panel" ? '<div>' + klIsian_(m, "panel", "Panel yang mana", "Misalnya badan depan", 80) + '<p class="pd-lun kl-ket">Jumlahnya dihitung per baju, bukan per lembar panel. Baju yang panelnya diambil tidak bisa dijahit lagi.</p></div>' : "") +
    '<div class="fp-wr kl-brg">' + blBisa_(m).map(function (y) {
      return '<div class="bl-brg' + (y.sz.length === 6 && y.sz.every(function (s) { return y.sisa[s] < 1000; }) ? " bl-6" : "") + '"><div class="bl-brgh"><b>' + blNamaBarang_(y) + '</b><span>siap <b>' + pdN_(y.n) + '</b></span></div>' +
        fpKisi_("KL|" + y.k, y.sz.map(function (s) { return { s: s }; }), m.isi, "Diambil klien, " + blSebut_(y), function (z) { return "dari " + pdN_(y.sisa[z.s]); }) + '</div>';
    }).join("") + '</div><div class="kl-dua">' + klIsian_(m, "oleh", "Diambil oleh", "Nama yang mengambil", 80) + klIsian_(m, "perlu", "Keperluan", "Boleh kosong, misalnya foto", 120) + '</div>' +
    '<div class="bl-tgb"><span class="pd-lbl">Tanggal diambil</span>' + blPilTgl_(m, "klTgl", "", "Tanggal diambil") + '</div>' +
    (m.lain ? klIsian_(m, "catatan", "Catatan", "Ikut tercetak di surat jalan", 300) : '<div>' + fpTaut_("Tambah catatan", "klLain", "") + '</div>'),
    { tanya: "keluar", kakiKls: "fp-tot", kaki: '<div>Diambil<br><span class="bl-bsr" data-kl-n></span> pcs</div>' + pdTombolUtama_(m, "Simpan", "klSimpan") });
}
function klHitung_(m) {
  const n = document.querySelector("#pd-ml [data-kl-n]"); if (!n) return;
  n.textContent = pdN_(klTotal_(m)); fpMerah_(klLebih_(m).map(function (x) { return "KL|" + x.y.k + "|" + x.s; })); klDrafSimpan_(m);
}

/* ---------- membuka, draf, menyimpan ---------- */

const KL_ISIAN = ["isi", "jenis", "panel", "oleh", "perlu", "catatan", "tgl", "tl", "kunci"];   // yang ikut ke draf; kunci kirimnya juga, jadi simpan yang jawabannya hilang tetap dikenali server
function klKunciDraf_(po) { return "fp_draf_klien_" + po; }
function klDrafSimpan_(m) {
  const d = { t: Date.now() }; KL_ISIAN.forEach(function (k) { d[k] = m[k]; });
  try { if (klTotal_(m) || m.gantung || [m.oleh, m.perlu, m.panel, m.catatan].some(pdT_)) sessionStorage.setItem(klKunciDraf_(m.po), JSON.stringify(d)); else sessionStorage.removeItem(klKunciDraf_(m.po)); } catch (e) { /* mode privat: draf hanya di memori */ }
}
function klDrafPulih_(m) {
  let d = null; try { d = JSON.parse(sessionStorage.getItem(klKunciDraf_(m.po)) || "null"); } catch (e) { /* rusak = tidak ada */ }
  if (!d || !d.isi || !d.kunci || !d.t || Date.now() - d.t > SP_DRAFT_UMUR_MS) return;
  KL_ISIAN.forEach(function (k) { m[k] = d[k]; }); m.lain = !!pdT_(m.catatan); m.pulih = m.kotor = true;
}
function klBaru_(po) { return { j: "klien", po: po, d: null, it: [], ln: [], isi: {}, jenis: "set", panel: "", oleh: "", perlu: "", catatan: "", lain: false, tgl: "0", tl: "", kunci: rjdKunciKirimBaru_(), jalan: false, galat: "", sibuk: "", gantung: false, kotor: false, pulih: false, sdh: false, jadi: null, urut: 0 }; }
function klBuka_(po) {
  const k = "klien|" + po, l = FP_DRAF[k], b = PD_ML;
  if (l && !l.jadi && (l.sibuk || l.gantung)) { if (l.gantung) l.pesan = { t: FP_PUTUS_JARING, galat: true }; pdMlBuka_(l); return; }   // jawabannya belum pasti: isian yang sama dikirim lagi dengan kunci yang sama
  let m = l && !l.jadi && l.kotor ? l : null;
  if (m) { m.pesan = null; m.pulih = true; } else { m = FP_DRAF[k] = klBaru_(po); klDrafPulih_(m); }
  if (!m.d && b && b.j === "bagi" && b.po === po && b.d) { m.d = b.d; m.it = b.it; }   // dari kartu Bagi ke Line: angkanya sudah ada, yang segar menyusul di belakang layar
  pdMlBuka_(m); blMuat_(m);
}
function klAktif_() { const m = PD_ML; return m && m.j === "klien" && m.d && !m.sibuk && !m.jadi ? m : null; }
function klUbah_(f, lihat) { return function (v) { const m = klAktif_(); if (!m) return; m.pesan = null; if (!lihat) m.kotor = true; fpGambar_(f(m, v)); }; }
/** -> { t: pesan, id: kotak yang mendapat kursor } | null */
function klSalah_(m) {
  const x = klLebih_(m)[0]; if (x) return { t: blSebut_(x.y) + " " + x.s + ": diisi " + pdN_(x.n) + ", siapnya " + pdN_(x.y.sisa[x.s]) + "." };
  if (!klTotal_(m)) return { t: "Isi dulu jumlah yang diambil.", id: blSiap_(m) ? "fp-k-KL|" + blBisa_(m)[0].k + "-0" : "" };
  if (m.jenis === "panel" && !pdT_(m.panel)) return { t: "Sebutkan panel yang mana.", id: "kl-panel" };
  if (!pdT_(m.oleh)) return { t: "Isi dulu nama yang mengambil.", id: "kl-oleh" };
  const iso = blIso_(m); return !iso ? { t: "Pilih dulu tanggal diambilnya.", id: "bl-d-" } : iso > spHariIniLokal_() ? { t: "Tanggal diambilnya paling lambat hari ini.", id: "bl-d-" } : null;
}
function klSimpan_() {
  const m = klAktif_(); if (!m) return;
  if (!pdBoleh_("keluar")) return blTolak_(m, "Potongan yang diambil klien diisi bagian PPIC.");
  const x = m.gantung ? null : klSalah_(m); if (x) return blTolak_(m, x.t, x.id);
  if (!pdSesi_()) return;
  const n = klTotal_(m), iso = blIso_(m), oleh = pdT_(m.oleh), siap = blSiap_(m), baris = blBisa_(m).map(function (y) {
    const q = {}; y.sz.forEach(function (s) { const v = fpAngka_(m, "KL|" + y.k + "|" + s); if (v) q[s] = v; });
    return { noSO: y.b.noSO, brand: y.b.brand, artikel: y.b.artikel, style: y.b.style, warna: y.b.warna, sizeQty: q };
  }).filter(function (b) { return Object.keys(b.sizeQty).length; });
  klDrafSimpan_(m); m.urut++; m.jalan = false;   // sisa yang dibaca sebelum ini sudah basi begitu catatannya tersimpan
  m.sibuk = "Menyimpan..."; pdMlPesan_(""); pdMlGambar_();
  pdKirim_("simpanPotonganKeluar", { idPermintaan: m.kunci, idPurchaseOrder: m.po, jenisKeluar: m.jenis === "panel" ? "Panel" : "Set Lengkap", komponen: m.jenis === "panel" ? pdT_(m.panel) : "", diambilOleh: oleh, keperluan: pdT_(m.perlu), tanggal: iso, catatan: pdT_(m.catatan), baris: baris }).then(function (r) {
    m.sibuk = "";
    if (!r.h) { m.gantung = !!r.putus; klDrafSimpan_(m); pdMlGagal_(m, "Belum tersimpan", r.putus ? FP_PUTUS_JARING : pdT_(r.teks).replace(/ -- /g, ", ")); if (!r.putus) blMuat_(m); return; }
    const h = r.h, lama = !!h.sudahTercatat; m.gantung = false; m.pesan = null;
    if (lama && h.dibatalkan) {   // kiriman pertama sempat tersimpan, lalu suratnya dibatalkan orang lain: jangan diaku tersimpan, dan jangan dicatat lagi tanpa ditanya
      m.kunci = rjdKunciKirimBaru_(); klDrafSimpan_(m); blMuat_(m);
      return pdMlGagal_(m, "Belum tersimpan", "Kiriman yang pertama sempat tersimpan, lalu dibatalkan (" + pdT_(h.noSuratJalan) + "). Kalau potongannya memang diambil, simpan sekali lagi.");
    }
    const kini = Number(h.totalQty) || n, siapa = lama && pdT_(h.diambilOleh) || oleh, beda = lama && (kini !== n || siapa !== oleh);
    m.kotor = false; m.jadi = { n: kini, sj: pdT_(h.noSuratJalan), oleh: siapa, iso: beda ? "" : iso, sisa: beda ? 0 : siap - kini, beda: beda };
    delete FP_DRAF["klien|" + m.po]; try { sessionStorage.removeItem(klKunciDraf_(m.po)); } catch (e) { /* mode privat */ }
    klTersimpan_(m.po);
    if (PD_ML === m) pdMlGambar_(true); else pdKabar_(pdN_(m.jadi.n) + " pcs tercatat diambil klien, surat jalan " + m.jadi.sj + ".");
  });
}
/** Yang siap dibagi berkurang (atau kembali): daftar pekerjaan, rincian order, dan form lama kalau sedang tampak dibaca ulang. */
function klTersimpan_(po) {
  spSesudahTulis_("keluar"); pdSesudah_(["bagi"]);
  if (window.SP_PO_AKTIF === po) { if (window.SP_TAB === "bagi") spMuatDistribusi(); else if (window.SP_TAB === "keluar") spMuatKeluar_(); }
}
/** Dari kartu ini dan dari "Sudah dibagi" di kartu Bagi ke Line. Satu surat jalan = semua warnanya. */
function klBatal_(sj) {
  const m = klAktif_() || blAktif_(), x = m && (klSurat_(m.d) || []).filter(function (y) { return y.sj && y.sj === sj; })[0]; if (!x || !pdBoleh_("keluar") || !pdSesi_()) return;
  rjdKartu_({ id: "kl-batal", judul: "Batalkan yang diambil klien", siapa: "<b>" + pdN_(x.n) + " pcs</b>, " + pdE_(x.oleh || "tanpa nama") + " &#183; " + pdE_(pdTgl_(x.iso)), ket: "Semua warna di surat jalan " + pdE_(sj) + " dibatalkan, dan potongannya bisa dibagi lagi. Hanya kalau salah catat atau tidak jadi dibawa. Barisnya tidak dihapus, hanya ditandai batal.",
    isian: [{ nama: "alasan", label: "Alasan pembatalan", maks: 300 }], tombol: "Batalkan catatannya", bahaya: true, diLuar: function (t) { if (t) pdKabarTetap_("Belum dibatalkan", t); },
    kirim: function (n) {
      return pdKirim_("batalkanPotonganKeluar", { noSuratJalan: sj, alasan: pdT_(n.alasan) }).then(function (r) {
        if (!m.jadi) blMuat_(m);
        if (!r.h) return r.putus ? "Jawaban server tidak sampai, jadi belum pasti dibatalkan. Daftarnya sedang dimuat ulang: lihat di sana." : r.teks;
        klTersimpan_(m.po); pdKabar_(pdN_(x.n) + " pcs yang tercatat diambil klien dibatalkan.");
        return true;
      });
    } });
}

/* ---------- sambungan ---------- */

if (BL_ADA) (function () {
  PD_KARTU.bagi = blKartu_; PD_KARTU.bagi.hitung = blHitung_;
  PD_KARTU.bagi.segar = function (m) { if (!m.sibuk) pdMlGambar_(false, true); };
  const tanggal = function (x, v) { x.tgl = v; return v === "x" ? "bl-d-" + (x.id ? x.id + "|" : "") : ""; };
  Object.assign(PD_AKSI, {
    blBuka: blBuka_, blSimpan: blSimpan_, blBatalkan: blBatalkan_, blLagi: blBuka_,
    blUlang: function () { const m = PD_ML; if (m && (m.j === "bagi" || m.j === "klien" || m.j === "pindah") && !m.jalan) { blMuat_(m); pdMlGambar_(); } },
    blSdh: blUbah_(function (m) { m.sdh = !m.sdh; }, true),
    blMau: blUbah_(function (m, id) { const i = m.mau.indexOf(id); if (i < 0) m.mau.push(id); else m.mau.splice(i, 1); }, true),
    blPilih: blUbah_(function (m) { m.pilih = true; m.mau = []; }, true),
    blBatalPilih: blUbah_(function (m) { m.pilih = !m.ln.length; m.mau = []; }, true),
    blLanjut: function () {
      const m = blAktif_(); if (!m || !m.mau.length) return;
      m.ln.forEach(function (l) { l.buka = false; });
      (m.d.daftarLine || []).map(function (l) { return pdT_(l.idLine); }).filter(function (id) { return m.mau.indexOf(id) !== -1 && !blDi_(m, id); }).forEach(function (id, i) { m.ln.push(blLineBaru_(m, id, !i)); });
      m.mau = []; m.pilih = false; m.kotor = true; m.pesan = null; pdMlGambar_(true);
    },
    blTambah: blUbah_(function (m, id) { if (blDi_(m, id)) return ""; const l = blLineBaru_(m, id, true); m.ln.push(l); m.pilih = false; blBukaLine_(m, l); return "bl-l-" + id; }),
    blLipat: blUbah_(function (m, id) { const l = blDi_(m, id), buka = l && !l.buka; m.ln.forEach(function (x) { x.buka = x === l && buka; }); }, true),
    blKeluar: blUbah_(function (m, id) {
      Object.keys(m.isi).forEach(function (k) { if (k.indexOf(id + "|") === 0) delete m.isi[k]; });
      m.ln = m.ln.filter(function (l) { return l.id !== id; }); if (!m.ln.length) m.pilih = true;
    }),
    blSisa: blUbah_(function (m, id) { m.ln.forEach(function (l) { l.auto = l.id === id && !l.auto; }); }),
    blSama: blUbah_(function (m, v) { const i = v.lastIndexOf("|"), l = blDi_(m, v.slice(0, i)); if (l) blSama_(m, l, Number(v.slice(i + 1))); }),
    blSamaSemua: blUbah_(function (m, i) { m.ln.forEach(function (l) { blSama_(m, l, Number(i)); }); }),
    blTgl: blUbah_(function (m, v) { return tanggal(m, v); }),
    blTglL: blUbah_(function (m, v) { const i = v.lastIndexOf("|"), l = blDi_(m, v.slice(0, i)); return l ? tanggal(l, v.slice(i + 1)) : ""; }),
    blTglB: blUbah_(function (m, id) { m.ln.forEach(function (l) { l.tb = l.id === id && !l.tb; }); }, true),
    blLain: blUbah_(function (m, id) { const l = blDi_(m, id); if (l) l.lain = true; return "bl-x1-" + id; }, true),
    blKosong: blUbah_(function (m) { m.isi = {}; m.ln = []; m.mau = []; m.pilih = true; m.pulih = false; m.tgl = "0"; m.tl = m.kd = m.sudah = ""; m.pp = {}; m.kunci = rjdKunciKirimBaru_(); blDrafSimpan_(m); m.kotor = false; if (m.gantung) { m.gantung = false; blMuat_(m); } }, true),
    klBuka: klBuka_, klSimpan: klSimpan_, klBatal: klBatal_,
    klJenis: klUbah_(function (m, v) { m.jenis = v; return v === "panel" ? "kl-panel" : ""; }),
    klTgl: klUbah_(function (m, v) { return tanggal(m, v); }),
    klLain: klUbah_(function (m) { m.lain = true; return "kl-catatan"; }, true),
    klSdh: klUbah_(function (m) { m.sdh = !m.sdh; }, true),
    klKosong: klUbah_(function (m) { const ulang = m.gantung, b = klBaru_(m.po); KL_ISIAN.forEach(function (k) { m[k] = b[k]; }); m.lain = m.pulih = m.kotor = m.gantung = false; klDrafSimpan_(m); if (ulang) blMuat_(m); }, true)
  });
  PD_KARTU.klien = klKartu_; PD_KARTU.klien.hitung = klHitung_; PD_KARTU.klien.segar = PD_KARTU.bagi.segar;
  /** Isian selain jumlah: "idLine|medan", "tl" untuk tanggal bersama, atau nama medannya di kartu yang diambil klien. Tidak menggambar ulang: pemilih tanggal di HP menutup kalau kotaknya diganti. */
  document.addEventListener("input", function (ev) {
    const t = ev.target, v = t && t.getAttribute ? t.getAttribute("data-bl") : null, m = v === null ? null : PD_ML; if (!m || (m.j !== "bagi" && m.j !== "klien" && m.j !== "pindah")) return;
    const i = v.lastIndexOf("|"), x = i < 0 ? m : blDi_(m, v.slice(0, i)); if (!x) return;
    x[v.slice(i + 1)] = t.value; if (x !== m && v.slice(i + 1) === "tl") x.tgl = "x"; m.kotor = true; if (m.pesan) pdMlPesan_(""); if (m.j === "klien") klDrafSimpan_(m); else blDrafSimpan_(m);
  });
  pdJ_("bagi").buka = "blBuka"; FP_PO.bagi = blBuka_; FP_PANEL.bagi = ["bl-daftar", "bagi"]; FP_PO.keluar = klBuka_;
})();
