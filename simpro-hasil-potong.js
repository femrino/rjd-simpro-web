/* ============================================================
 * CATAT HASIL POTONG, SEKALIGUS QC POTONG (17 Des 2026; Femri memilih opsi B "cukup yang beda" dari dua pratinjau; butuh gs yang punya rute simpanPotong)
 * ============================================================
 * Dua kartu di #pd-ml:
 *   PD_KARTU.potong        angkanya dari gelaran (Cutting per roll). Staf menjawab satu pertanyaan, dan hanya mencatat yang beda. Semua warna satu
 *                          order disimpan sekali: hasil potong, QC Potong, dan pengurangan cacatnya.
 *   PD_KARTU.potongulang   cacat yang dijanjikan dipotong ulang: sudah dipotong, atau tidak jadi diganti.
 * Hanya dimuat di /p/produksi.html, SESUDAH simpro-form-produksi.js (kisi size, draf, daftar jenis cacat, sambungan FP_PO) dan SEBELUM simpro-spk.js.
 * Kalau berkas ini gagal dimuat, yang terbuka form Hasil Potong yang lama. Form lama itu cadangan, bukan kode mati.
 *
 * TIDAK ADA RUMUS GELARAN DI SINI: "sudah digelar, belum dicatat" = `belum` per size dari rute getPotongBelumDicatat. Yang dihitung di layar hanya yang
 * sedang diisi. Server memeriksanya lagi di dalam kuncinya, dan menolak kalau gelaran atau catatannya berubah sejak kartunya dibuka (`jejak`).
 *
 * Tiga keadaan (hsKeadaan_): "roll" = ada gelaran yang belum dicatat; "habis" = semua gelarannya sudah dicatat; "sendiri" = diisi per size, untuk order
 * atau warna yang gelarannya belum masuk Cutting per roll.
 *
 * Keadaan kartu (m): po, d (satu order dari server), ulang (cacat yang menunggu diganti), sendiri, jwb (null = belum dijawab, false = semua bagus atau
 * tidak ada cacat, true = ada), c ([{ id, k: cacat | belum | lebih, w: kunci warna, j, teks, g: ulang | tidak }]), buka (catatan yang terbuka),
 * isi ("q<kunci warna>|size" = dipotong, "c<id>|size" = yang beda), lain (baris tanggal terbuka), tgl, oleh, cat, sidik (jejak semua warna saat
 * dijawab), kunci (ID Permintaan), gantung (jawaban simpan tidak sampai).
 *
 * Angka yang berubah sambil mengetik ditulis di [data-hs-h] oleh .hitung; di markupnya kosong (pola simpro-bagi-line.js).
 * Hak: tab "cutting" (SP_BAGIAN_TAB); bagian lain hanya melihat. Semua kelas berawalan hs-; gayanya di simpro-hasil-potong.css.
 * PENJAGA: uji/jalan250.py; servernya segmen GA di uji-gs.js. */

const HS_ADA = typeof FP_ADA !== "undefined" && FP_ADA, HS_OLEH = "Tim Cutting";
const HS_BEDA = [["cacat", "Cacat"], ["belum", "Belum dipotong"], ["lebih", "Lebih banyak"]];
const HS_GANTI = [["ulang", "Dipotong ulang", "masuk daftar kerja"], ["tidak", "Tidak diganti", "jumlahnya berkurang"]];
const HS_KET = { belum: "Tetap menunggu di daftar ini, dicatat nanti sesudah dipotong.", lebih: "Tetap tersimpan. Biasanya ada roll yang belum dicatat di Cutting per roll, jadi ordernya ditandai." };

/* ---------- warna, size, hitungan ---------- */

function hsSum_(q) { return fpJumlah_(Object.keys(q || {}), function (s) { return q[s]; }); }
function hsKeadaan_(m) { return !m.d ? "" : !m.d.adaGelaran || m.sendiri ? "sendiri" : m.d.belum > 0 ? "roll" : "habis"; }
/** Warna yang sama sekali belum digelar dan belum penuh dicatat. */
function hsTanpa_(m) { return m.d.warna.filter(function (w) { return !hsSum_(w.siap) && !w.tunggu && hsSum_(w.dicatat) < hsSum_(w.order); }); }
function hsWarna_(m) {
  if (hsKeadaan_(m) !== "sendiri") return m.d.warna.filter(function (w) { return hsSum_(w.belum) > 0; });
  return (m.d.adaGelaran && m.d.belum > 0 ? hsTanpa_(m) : m.d.warna).filter(function (w) { return hsSum_(w.order) > 0; });
}
/** Nama warnanya saja kalau ordernya satu barang; kalau tidak, "Atasan Krem". */
function hsNama_(m, w) {
  const n = pdNama_(w.artikel, w.style), satu = pdUnik_(m.d.warna.map(function (x) { return [x.artikel, x.style].map(pdT_).join("|"); })).length < 2;
  return (satu ? pdT_(w.warna) : [n.gaya || n.nama, pdT_(w.warna)].filter(Boolean).join(" ")) || n.nama;
}
/** Size yang bisa diisi: yang digelar; "lebih banyak" dan isian sendiri memakai semua size ordernya. */
function hsUkuran_(m, w, jenis) {
  const a = {}, ambil = function (q) { Object.keys(q || {}).forEach(function (s) { if (Number(q[s]) > 0) a[s] = true; }); };
  ambil(w.belum); if (jenis === "lebih" || hsKeadaan_(m) === "sendiri") { ambil(w.order); ambil(w.siap); }
  return fpUkuranUrut_(Object.keys(a));
}
function hsW_(m, c) { const W = hsWarna_(m); return W.length === 1 ? W[0] : W.filter(function (w) { return w.k === c.w; })[0] || null; }
function hsQty_(m, c) { const w = hsW_(m, c), q = {}; if (w) hsUkuran_(m, w, c.k).forEach(function (s) { const n = fpAngka_(m, "c" + c.id + "|" + s); if (n) q[s] = n; }); return q; }
/** Satu pintu hitungan: dipotong per warna, cacat, belum, lebih, dan yang siap dibagi ke line. salah = kalimat pertama yang tidak masuk akal. */
function hsHit_(m) {
  const sendiri = hsKeadaan_(m) === "sendiri", r = { n: 0, cacat: 0, belum: 0, lebih: 0, ulang: 0, siap: 0, salah: "", merah: [], w: [] }, ada = m.jwb === true ? m.c : [];
  hsWarna_(m).forEach(function (w) {
    const punya = ada.filter(function (c) { return hsW_(m, c) === w; }), j = { cacat: {}, belum: {}, lebih: {} }, pot = {};
    punya.forEach(function (c) { const q = hsQty_(m, c); Object.keys(q).forEach(function (s) { j[c.k][s] = (j[c.k][s] || 0) + q[s]; r[c.k] += q[s]; if (c.k === "cacat" && c.g === "ulang") r.ulang += q[s]; }); });
    hsUkuran_(m, w, "lebih").forEach(function (s) {
      const lb = j.lebih[s] || 0, dasar = sendiri ? fpAngka_(m, "q" + w.k + "|" + s) : (Number(w.belum[s]) || 0) + lb, kurang = (j.cacat[s] || 0) + (j.belum[s] || 0);
      if (kurang > dasar) {
        if (!r.salah) r.salah = hsNama_(m, w) + " " + s + ": " + (sendiri ? "cacat " + pdN_(kurang) + ", padahal yang dipotong " : "yang beda " + pdN_(kurang) + ", padahal digelar ") + pdN_(dasar) + ".";
        punya.forEach(function (c) { if (c.k !== "lebih") r.merah.push("c" + c.id + "|" + s); });
      }
      const n = dasar - (j.belum[s] || 0); if (n > 0) { pot[s] = n; r.n += n; }
    });
    r.w.push({ w: w, pot: pot, c: punya.filter(function (c) { return c.k === "cacat"; }) });
  });
  r.siap = r.n - r.cacat; return r;
}
function hsRinci_(r) { return [r.cacat ? pdN_(r.cacat) + " cacat" : "", r.belum ? pdN_(r.belum) + " belum dipotong" : "", r.lebih ? pdN_(r.lebih) + " lebih dari gelaran" : ""].filter(Boolean).join(", "); }
function hsNamaC_(c) { return c.k === "cacat" ? fpQNama_(c) || "Cacat" : HS_BEDA.filter(function (b) { return b[0] === c.k; })[0][1]; }
function hsTeksUk_(q) { return fpUkuranUrut_(Object.keys(q)).map(function (s) { return s + " " + pdN_(q[s]); }).join(", "); }
/** Catatan pertama yang belum lengkap -> { c: id, t: pesannya, id: kotak yang dituju } | null */
function hsKurang_(m) {
  for (let i = 0; i < m.c.length; i++) {
    const c = m.c[i], w = hsW_(m, c), cct = c.k === "cacat", u = "hs-c" + c.id, t = cct && !c.j ? "Pilih jenis cacatnya." : cct && c.j === FP_LAIN && !pdT_(c.teks) ? "Tulis dulu cacat apa."
      : !w ? "Pilih warnanya." : !hsSum_(hsQty_(m, c)) ? "Isi berapa pcs, di size mana." : cct && !c.g ? "Pilih dipotong ulang atau tidak diganti." : "";
    if (t) return { c: c.id, t: t, id: /^Tulis/.test(t) ? "hs-x-" + c.id : /^Isi/.test(t) ? "fp-k-c" + c.id + "-0" : u };
  }
  return null;
}
/** Yang menahan penyimpanan -> { t, id, c } | null */
function hsSalah_(m, r) {
  const sendiri = hsKeadaan_(m) === "sendiri";
  if (sendiri && !r.n) return { t: "Belum ada jumlah yang diisi." };
  if (sendiri && m.jwb === null) return { t: "Jawab dulu: ada potongan yang cacat?", id: "hs-tny" };
  const k = m.jwb ? hsKurang_(m) : null; if (k) return k;
  if (r.salah) return { t: r.salah };
  if (!r.n) return { t: "Semuanya belum dipotong, jadi belum ada yang perlu disimpan." };
  return hsSalahTgl_(m);
}
function hsIso_(m) { return m.lain ? m.tgl : spHariIniLokal_(); }
function hsSalahTgl_(m) {
  const t = hsIso_(m); return !/^\d{4}-\d{2}-\d{2}$/.test(t) ? { t: "Isi dulu tanggal potongnya.", id: "hs-x-tgl" } : t > spHariIniLokal_() ? { t: "Tanggal potongnya sesudah hari ini.", id: "hs-x-tgl" } : null;
}

/* ---------- rupa ---------- */

function hsH_(kode, kls) { return '<span data-hs-h="' + kode + '"' + (kls ? ' class="' + kls + '"' : "") + '></span>'; }
function hsFl_(label, kode, nilai, opsi) { return '<label class="pd-fl"><span>' + label + '</span><input autocomplete="off" data-hs="' + pdE_(kode) + '" id="hs-x-' + pdE_(kode) + '" value="' + pdE_(nilai) + '" ' + (opsi || 'type="text" maxlength="80"') + '></label>'; }
/** a = [[nilai, tulisan, keterangan kecil], ...] */
function hsSeg_(aksi, awal, a, kini, kls, sebut) {
  return '<div aria-label="' + pdE_(sebut) + '" class="pd-seg' + (kls ? " " + kls : "") + '" role="group">' + a.map(function (x) {
    return '<button aria-pressed="' + (x[0] === kini) + '" data-pd="' + aksi + '" data-v="' + pdE_(awal + x[0]) + '" id="' + aksi + '-' + pdE_(awal + x[0]) + '" type="button">' + x[1] + (x[2] ? '<small>' + x[2] + '</small>' : "") + '</button>';
  }).join("") + '</div>';
}
function hsChip_(judul, aksi, id, a, kini) {
  return '<div><span class="pd-lbl">' + judul + '</span><div aria-label="' + pdE_(judul) + '" class="fp-chp" role="group">' + a.map(function (x) {
    return '<button aria-pressed="' + (x[0] === kini) + '" data-pd="' + aksi + '" data-v="' + pdE_(id + "|" + x[0]) + '" type="button">' + pdE_(x[1]) + '</button>';
  }).join("") + '</div></div>';
}
function hsUk_(q) { return fpUkuranUrut_(Object.keys(q || {}).filter(function (s) { return Number(q[s]) > 0; })).map(function (s) { return '<u>' + pdE_(s) + ' <b>' + pdN_(q[s]) + '</b></u> '; }).join(""); }
function hsAtas_(n, judul, ket) { return '<div class="hs-atas"><b class="pd-num">' + pdN_(n) + '</b><div><b>' + judul + '</b><small>' + ket + '</small></div></div>'; }
/** Yang tertahan karena pasangan kainnya belum digelar, dan yang digelar tapi tidak ada di rincian order: disebut, tidak dihitung. */
function hsTunggu_(m) {
  return m.d.warna.filter(function (w) { return w.tunggu; }).map(function (w) {
    return '<p class="hs-ket">' + pdN_(w.tunggu.n) + ' potong ' + pdE_(hsNama_(m, w)) + ' lagi belum dihitung, masih menunggu ' + ((w.tunggu.kain || []).length ? 'kain ' + pdE_(w.tunggu.kain.join(" dan ")) : "pasangannya") + '.</p>';
  }).join("") + (m.d.asing || []).filter(function (x) { return Number(x.belum) > 0; }).map(function (x) {
    return '<p class="hs-ket pd-kun">' + pdN_(x.belum) + ' potong ' + pdE_([x.style, x.warna].filter(Boolean).join(" ")) + ' juga sudah digelar, tapi warnanya tidak ada di rincian order. Betulkan dulu di Cutting per roll atau di ordernya.</p>';
  }).join("");
}
function hsLain_(m) {
  if (!m.lain) return '<div class="hs-brt"><span>Dipotong hari ini oleh ' + HS_OLEH + '</span>' + fpTaut_("Ubah", "hsLain", "", "tanggal dan yang memotong") + '</div>';
  return '<div class="pd-dua" id="hs-lain">' + hsFl_("Tanggal potong", "tgl", m.tgl, 'type="date" max="' + spHariIniLokal_() + '"') + hsFl_("Dipotong oleh", "oleh", m.oleh, 'type="text" maxlength="80" placeholder="' + HS_OLEH + '"') +
    hsFl_("Catatan", "cat", m.cat, 'type="text" maxlength="300" placeholder="boleh kosong"') + '</div>';
}
function hsJenis_(c) {
  const p = FP_QC.master && FP_QC.master.jenisCacatPerTahap, a = ((p && p.Potong) || []).map(pdT_).filter(function (j) { return j && !/^lain(nya)?$/i.test(j); });   // "Lainnya" milik kartu ini, dan menanyakan apa
  if (c.j && c.j !== FP_LAIN) a.push(c.j);
  return pdUnik_(a).concat(FP_LAIN).map(function (j) { return [j, j === FP_LAIN ? "Lainnya" : j]; });
}
/** Satu catatan: yang sudah diisi terlipat jadi satu baris, yang sedang diisi terbuka. */
function hsCatatan_(m) {
  const sendiri = hsKeadaan_(m) === "sendiri", W = hsWarna_(m), banyak = m.c.length > 1;
  return m.c.map(function (c, i) {
    const w = hsW_(m, c), id = c.id, cct = c.k === "cacat";
    if (id !== m.buka) {
      const g = HS_GANTI.filter(function (x) { return x[0] === c.g; })[0], q = hsTeksUk_(hsQty_(m, c));
      return '<div class="fp-wr"><div class="fp-brs"><div><b>' + pdE_(hsNamaC_(c)) + '</b><small>' + pdE_([w ? hsNama_(m, w) : "", q || "jumlahnya belum diisi"].filter(Boolean).join(" ")) + (cct && g ? ", " + g[1].toLowerCase() : "") + '</small></div><span class="hs-ak">' +
        fpTaut_("Ubah", "hsCBuka", id, hsNamaC_(c)) + fpTaut_("Hapus", "hsCBuang", id, hsNamaC_(c)) + '</span></div></div>';
    }
    return '<div class="fp-wr" id="hs-c' + id + '">' + fpWrh_((sendiri ? "Cacat" : "Yang beda") + (banyak ? " " + (i + 1) : ""), banyak ? fpTaut_("Hapus", "hsCBuang", id, "catatan " + (i + 1)) : "") + '<div class="fp-dlm">' +
      (sendiri ? "" : '<div><span class="pd-lbl">Kenapa beda?</span>' + hsSeg_("hsKenapa", id + "|", HS_BEDA, c.k, "hs-knp", "Kenapa beda") + '</div>') +
      (W.length > 1 ? hsChip_("Warna", "hsWrn", id, W.map(function (x) { return [x.k, hsNama_(m, x)]; }), w ? w.k : "") : "") +
      (cct ? hsChip_("Cacatnya", "hsJenis", id, hsJenis_(c), c.j) + (FP_QC.master ? "" : '<p class="fp-ptj">' + (FP_QC.galat ? "Daftar jenis cacat gagal dimuat. Tulis saja di Lainnya, atau " + fpTaut_("coba lagi", "fpQMaster") + "." : "Memuat daftar jenis cacat...") + '</p>') +
        (c.j === FP_LAIN ? hsFl_("Cacat apa?", id, c.teks, 'type="text" maxlength="60"') : "") : "") +
      (w ? '<div><span class="pd-lbl">Berapa pcs, di size mana</span>' + fpKisi_("c" + id, hsUkuran_(m, w, c.k).map(function (s) { return { s: s }; }), m.isi, hsNamaC_(c) + " " + hsNama_(m, w)) + '</div>' : "") +
      (cct ? '<div><span class="pd-lbl">Diganti?</span>' + hsSeg_("hsGanti", id + "|", HS_GANTI, c.g, "fp-nsb", "Diganti") + '</div>' : '<p class="hs-ktk">' + HS_KET[c.k] + '</p>') + '</div></div>';
  }).join("") + '<div>' + fpTaut_(sendiri ? "+ Tambah cacat lain" : "+ Tambah yang beda lagi", "hsCTambah") + '</div>';
}
function hsTanya_(judul, ket, m, ya, tidak) {
  return '<div id="hs-tny"><span class="fp-tnj">' + judul + '</span><p class="fp-pet">' + ket + '</p>' + hsSeg_("hsJawab", "", [["0", tidak], ["1", ya]], m.jwb === null ? "" : m.jwb ? "1" : "0", "fp-bsr", judul) + '</div>' + (m.jwb ? hsCatatan_(m) : "");
}
function hsKaki_(m, siap) {
  if (!siap && !m.sibuk) return { kakiKls: "fp-kaki", kaki: fpBtn_("Simpan", "hsSimpan", "", "pd-ut", true) };
  return { kakiKls: "fp-tot", kaki: '<div>Siap dibagi ke line<br>' + hsH_("siap", "hs-bsr") + ' pcs' + hsH_("rinci", "hs-rnc") + '</div>' + pdTombolUtama_(m, "Simpan", "hsSimpan") };
}
function hsPulih_(m) { return m.pulih ? '<div class="pd-galat pd-pulih"><span><b>Melanjutkan isian yang tadi.</b> Ini belum tersimpan.</span>' + pdTombol_("Kosongkan", "hsKosong", "", "pd-kc") + '</div>' : ""; }
function hsSiapa_(po) { const n = pdNamaPO_(pdPO_(po), po); return pdE_(n.nama) + ' &#183; ' + fpNoPO_(po, n.nama); }
/** "belum ada gelarannya" untuk sebagian warna: satu tautan ke isian sendiri. */
function hsSebagian_(m) {
  const a = hsTanpa_(m); if (!a.length || !pdBoleh_("cutting")) return "";
  return '<p class="hs-ket">' + pdE_(a.map(function (w) { return hsNama_(m, w); }).join(", ")) + ' belum ada gelarannya. ' + fpTaut_("Isi sendiri", "hsSendiri", "1", "jumlahnya per size") + '</p>';
}

function hsKartu_(m) {
  const g = { judul: "Catat hasil potong", siapa: hsSiapa_(m.po), bd: "pd-form", kls: "hs-md" }, boleh = pdBoleh_("cutting"), gabung = function (isi, x) { return Object.assign(g, { isi: isi }, x); };
  if (!m.d) return gabung(m.galat ? pdUlangHtml_(m.galat, "hsUlang", "") : spMuatHtml_("Memuat yang sudah digelar..."));
  const mode = hsKeadaan_(m), W = hsWarna_(m), ulangi = m.galat ? pdUlangHtml_("Belum bisa diperbarui. " + m.galat, "hsUlang", "") : "", kunci = boleh ? "" : fpLihatSaja_("cutting");
  if (mode === "roll") {
    return gabung(hsPulih_(m) + ulangi + kunci + '<div class="fp-wr">' + hsAtas_(m.d.belum, "pcs sudah digelar", "belum dicatat hasil potongnya") + W.map(function (w) {
      return '<div class="fp-brs"><div><b>' + pdE_(hsNama_(m, w)) + '</b><small class="hs-uk">' + hsUk_(w.belum) + '</small></div><b class="pd-num">' + pdN_(hsSum_(w.belum)) + '</b></div>';
    }).join("") + '</div>' + hsTunggu_(m) + hsSebagian_(m) + (!boleh ? "" : hsTanya_("Semua sudah dipotong dan bagus?", "Hitung dulu potongannya, baru jawab.", m, "Ada yang beda", "Ya, semua") + (m.jwb === null ? "" : hsLain_(m))), boleh ? hsKaki_(m, m.jwb !== null) : null);
  }
  const sudah = fpJumlah_(W, function (w) { return hsSum_(w.dicatat); }), order = fpJumlah_(W, function (w) { return hsSum_(w.order); });
  if (mode === "habis") {
    const semua = fpJumlah_(m.d.warna, function (w) { return hsSum_(w.order); });
    return gabung(ulangi + kunci + '<div class="fp-wr">' + pdKosong_(m.d.siap > 0 ? "Semua yang sudah digelar sudah dicatat" : "Belum ada yang bisa dicatat", m.d.siap > 0 ? pdN_(m.d.dicatat) + " pcs dicatat, ordernya " + pdN_(semua) + " pcs." : "Gelarannya belum lengkap.") + '</div>' + hsTunggu_(m) + hsMenunggu_(m, boleh) +
      (boleh ? '<p class="hs-ket">Ada potongan yang belum masuk Cutting per roll? ' + fpTaut_("Isi sendiri", "hsSendiri", "1", "jumlahnya per size") + '</p>' : ""), { kaki: pdTombol_("Tutup", "tutup", ""), kakiKls: "fp-kaki" });
  }
  const sebab = !m.d.adaGelaran ? "Gelaran order ini belum dicatat di Cutting per roll, jadi jumlahnya diisi sendiri." : m.d.belum > 0 ? pdE_(W.map(function (w) { return hsNama_(m, w); }).join(", ")) + " belum ada gelarannya di Cutting per roll, jadi jumlahnya diisi sendiri."
    : "Semua yang digelar sudah dicatat. Yang diisi di sini di luar gelaran, jadi ordernya ditandai.";
  return gabung(hsPulih_(m) + ulangi + kunci + '<p class="pd-cttn pd-kotak hs-ktr"><span>' + sebab + (m.d.adaGelaran ? " " + fpTaut_("Kembali", "hsSendiri", "0", "ke yang sudah digelar") : "") + '</span></p>' +
    '<div class="fp-sel3 hs-dua"><div>Order<b>' + pdN_(order) + '</b></div><div>Sudah dicatat<b>' + pdN_(sudah) + '</b></div></div>' + (!boleh ? "" : '<div class="hs-dw">' + W.map(function (w) {
      const ada = hsSum_(w.dicatat) > 0, nama = hsNama_(m, w), i = m.d.warna.indexOf(w);
      return '<div class="pd-wr"><div class="pd-wrk"><div><b>' + pdE_(nama) + '</b>' + hsH_("w." + i) + '</div>' + fpBtn_(ada ? "Sisa order" : "Sesuai order", "hsPenuh", i, "pd-kc") + '</div>' + hsUkuran_(m, w, "lebih").map(function (s) {
        const k = "q" + w.k + "|" + s, d = Number(w.dicatat[s]) || 0;
        return '<label class="pd-ssz"><b>' + pdE_(s) + '</b><span>order ' + pdN_(w.order[s] || 0) + (d ? ", sudah " + pdN_(d) : "") + '</span><input aria-label="' + pdE_(nama + " size " + s) + '" autocomplete="off" data-pd-qty="' + pdE_(k) + '" enterkeyhint="next" id="hs-q-' + i + "-" + pdE_(s) + '" inputmode="numeric" maxlength="5" placeholder="0" type="text" value="' + pdE_(m.isi[k]) + '"></label>';
      }).join("") + '</div>';
    }).join("") + '</div>' + hsTanya_("Ada potongan yang cacat?", "Jumlah di atas tetap diisi semua, yang cacat dikurangi sendiri.", m, "Ada", "Tidak ada") + hsLain_(m)), boleh ? Object.assign({ lebar: W.length > 1 }, hsKaki_(m, true)) : null);
}
function hsHitung_(m) {
  if (!m.d || !pdBoleh_("cutting") || hsKeadaan_(m) === "habis") return;
  const r = hsHit_(m);
  document.querySelectorAll("#pd-ml [data-hs-h]").forEach(function (x) {
    const a = x.getAttribute("data-hs-h").split("."), w = a[0] === "w" ? m.d.warna[a[1]] : null, y = w && r.w.filter(function (z) { return z.w === w; })[0];
    x.textContent = a[0] === "siap" ? (r.salah ? "—" : pdN_(r.siap)) : a[0] === "rinci" ? hsRinci_(r) : y ? pdN_(hsSum_(y.pot)) + " pcs" : "";
  });
  fpMerah_(r.merah); hsDrafSimpan_(m);
}

/* ---------- membuka, memuat, draf ---------- */

let HS_NO = 0;
function hsCBaru_() { return { id: "h" + (++HS_NO) + Math.random().toString(36).slice(2, 5), k: "cacat", w: "", j: "", teks: "", g: "" }; }
function hsBaru_(po) { return { j: "potong", po: po, d: null, ulang: [], sendiri: false, jwb: null, c: [], buka: "", isi: {}, lain: false, tgl: "", oleh: "", cat: "", sidik: "", kunci: rjdKunciKirimBaru_(), jalan: false, galat: "", sibuk: "", gantung: false, kotor: false, pulih: false, urut: 0 }; }
function hsKunciDraf_(po) { return "fp_draf_potong_" + po; }
const HS_MEDAN_DRAF = ["sendiri", "jwb", "c", "buka", "lain", "tgl", "oleh", "cat", "sidik", "kunci"];
/** Ada yang diketik: itu yang layak dilanjutkan. Jawaban "Ya, semua" saja tidak disimpan: satu ketukan, dan angkanya harus dilihat lagi. */
function hsTerisi_(m) { return Object.keys(m.isi).some(function (k) { return pdT_(m.isi[k]) !== ""; }) || m.c.some(function (c) { return c.j || c.teks || c.g; }); }
function hsDrafSimpan_(m) {
  try {
    if (!m.kotor || !hsTerisi_(m)) { sessionStorage.removeItem(hsKunciDraf_(m.po)); return; }
    const d = { t: Date.now(), isi: {} }; Object.keys(m.isi).forEach(function (k) { if (pdT_(m.isi[k]) !== "") d.isi[k] = m.isi[k]; });
    HS_MEDAN_DRAF.forEach(function (k) { d[k] = m[k]; }); sessionStorage.setItem(hsKunciDraf_(m.po), JSON.stringify(d));
  } catch (e) { /* mode privat: draf hanya di memori */ }
}
function hsDrafPulih_(m) {
  let d = null; try { d = JSON.parse(sessionStorage.getItem(hsKunciDraf_(m.po)) || "null"); } catch (e) { /* rusak = tidak ada */ }
  if (!d || !d.isi || !Array.isArray(d.c) || !d.kunci || !d.t || Date.now() - d.t > SP_DRAFT_UMUR_MS) return;
  m.isi = d.isi; HS_MEDAN_DRAF.forEach(function (k) { if (d[k] !== undefined) m[k] = d[k]; }); m.pulih = m.kotor = true;
}
function hsBuka_(po) {
  const k = "potong|" + po, l = FP_DRAF[k];
  if (l && (l.sibuk || l.gantung)) { if (l.gantung) l.pesan = { t: FP_PUTUS_JARING, galat: true }; pdMlBuka_(l); return; }   // jawabannya belum pasti: isian yang sama dikirim lagi dengan kunci yang sama
  let m = l && l.kotor && hsTerisi_(l) ? l : null;
  if (m) { m.pesan = null; m.pulih = true; } else { m = FP_DRAF[k] = hsBaru_(po); hsDrafPulih_(m); }
  if (m.jwb) fpQMaster_();
  pdMlBuka_(m); hsMuat_(m);
}
function hsMuat_(m) {
  const urut = ++m.urut; m.jalan = true; m.galat = "";
  pdBaca_("getPotongBelumDicatat", { payload: { idPurchaseOrder: m.po } }).then(function (d) {
    if (m.urut !== urut) return false;
    m.d = d.po; m.ulang = d.ulang || []; return true;
  }, function (e) { if (m.urut !== urut) return false; m.galat = spPesanGalat_(e, "Gelaran order ini"); return true; }).then(function (kini) {
    if (!kini) return;
    m.jalan = false; if (!m.galat) hsTiba_(m);
    if (PD_ML === m && !m.sibuk) pdMlGambar_(false, true);
  });
}
/** Angkanya berubah sejak dijawab: jawabannya gugur ("Ya, semua" untuk 520 bukan jawaban untuk 540), yang sudah diketik tetap ada. Kuncinya baru:
 *  kalau simpanan yang dulu ternyata masuk, jejaknya yang menolak pencatatan dobel. */
function hsTiba_(m) {
  const sidik = m.d.warna.map(function (w) { return w.k + "=" + w.jejak; }).join(";"), dulu = m.sidik; m.sidik = sidik;
  if (!dulu || dulu === sidik || (m.jwb === null && !hsTerisi_(m))) return;
  m.jwb = null; m.kunci = rjdKunciKirimBaru_();
  if (!m.pesan) m.pesan = { t: "Gelaran atau hasil potongnya berubah sejak tadi. Periksa angkanya, lalu jawab lagi.", galat: true };
}

/* ---------- mengisi dan menyimpan ---------- */

function hsAktif_(j) { const m = PD_ML; return m && m.j === (j || "potong") && (m.d || m.x) && !m.sibuk && !m.jadi && pdBoleh_("cutting") ? m : null; }
/** Satu ketukan yang mengubah kartu. f mengembalikan id yang digulirkan ke layar, dan mendapat kursor kalau itu kotak isian. */
function hsUbah_(f, lihat, j) { return function (v) { const m = hsAktif_(j); if (!m) return; m.pesan = null; if (!lihat) m.kotor = true; fpGambar_(f(m, v)); }; }
function hsTolak_(m, t, id) { m.pesan = { t: t, galat: true }; fpGambar_(id); }
/** "id|nilai" milik satu catatan; nilainya boleh memuat "|" (kunci warna). */
function hsC_(f) { return hsUbah_(function (m, v) { const i = v.indexOf("|"), c = m.c.filter(function (x) { return x.id === v.slice(0, i); })[0]; return c ? f(c, v.slice(i + 1), m) : ""; }); }
function hsBuang_(m, id) { m.c = m.c.filter(function (c) { return c.id !== id; }); Object.keys(m.isi).forEach(function (k) { if (k.indexOf("c" + id + "|") === 0) delete m.isi[k]; }); }

function hsSimpan_() {
  const m = hsAktif_(), mode = m && hsKeadaan_(m); if (!m || mode === "habis" || (mode === "roll" && m.jwb === null)) return;
  const r = hsHit_(m), x = m.gantung ? null : hsSalah_(m, r); if (x) { if (x.c) m.buka = x.c; return hsTolak_(m, x.t, x.id); }
  if (!pdSesi_()) return;
  const sisa = mode === "roll" ? r.belum : 0, nama = pdNamaPO_(pdPO_(m.po), m.po).nama;
  hsDrafSimpan_(m); m.urut++; m.jalan = false;   // yang dibaca sebelum ini sudah basi begitu simpanannya masuk
  m.sibuk = "Menyimpan..."; pdMlPesan_(""); pdMlGambar_();
  pdKirim_("simpanPotong", { idPermintaan: m.kunci, idPurchaseOrder: m.po, tanggalPotong: hsIso_(m), dipotongOleh: pdT_(m.oleh) || HS_OLEH, catatan: pdT_(m.cat), adaCacat: r.cacat > 0, baris: r.w.filter(function (y) { return hsSum_(y.pot); }).map(function (y) {
    return { brand: y.w.brand, artikel: y.w.artikel, style: y.w.style, warna: y.w.warna, jejak: y.w.jejak, sizeQty: y.pot, cacat: y.c.map(function (c) { return { jenisCacat: fpQNama_(c), ganti: c.g, sizeQty: hsQty_(m, c) }; }) };
  }) }).then(function (h) {
    m.sibuk = "";
    if (!h.h) { m.gantung = !!h.putus; pdMlGagal_(m, "Hasil potong belum tersimpan", h.putus ? FP_PUTUS_JARING : pdT_(h.teks).replace(/ -- /g, ", ")); if (!h.putus) hsMuat_(m); return; }
    h = h.h; m.gantung = m.kotor = false; m.pesan = null;
    delete FP_DRAF["potong|" + m.po]; try { sessionStorage.removeItem(hsKunciDraf_(m.po)); } catch (e) { /* mode privat */ }
    if (PD_ML === m) pdMlTutup_();
    hsTersimpan_(m.po);
    const teks = hsKabar_(h, nama, sisa);
    if (h.beda) pdKabarTetap_("Sudah tercatat sebelumnya", "Yang tersimpan " + pdN_(h.dipotong) + " pcs dipotong" + (Number(h.cacat) ? ", " + pdN_(h.cacat) + " cacat" : "") + ", dari simpanan yang tadi jawabannya tidak sampai. Yang diubah sesudah itu tidak ikut tersimpan.");
    else if (h.galatQC) pdKabarTetap_("Hasil potong tersimpan", teks + " Catatan QC Potong-nya gagal ditulis, tapi jumlahnya sudah benar, jadi jangan diisi lagi.", [{ n: "Sebabnya", k: h.galatQC }]);
    else pdKabar_(teks);
  });
}
function hsKabar_(h, nama, sisa) {
  const siap = Number(h.siap) || 0, ulang = Number(h.ulang) || 0, lebih = Number(h.lebih) || 0;
  return (siap ? pdN_(siap) + " pcs " + nama + " siap dibagi ke line." : pdN_(h.cacat) + " pcs " + nama + " dicatat cacat.") + (ulang ? " " + pdN_(ulang) + " pcs masuk daftar potong ulang." : "") +
    (sisa ? " " + pdN_(sisa) + " pcs masih menunggu dipotong." : "") + (lebih ? " Lebih " + pdN_(lebih) + " dari gelaran, ordernya ditandai." : "");
}
/** Daftar pekerjaan, rincian order, dan form lama kalau sedang tampak: semuanya dibaca ulang. */
function hsTersimpan_(po) {
  spSesudahTulis_("cutting qc"); pdSesudah_(PD_TURUNAN.potong);
  if (window.SP_TAB === "cutting" && window.SP_PO_AKTIF === po) spMuatCutting();
}

/* ============================================================
 * POTONG ULANG YANG CACAT
 * ============================================================
 * Satu catatan cacat (ID QC) yang tadi dijawab "Dipotong ulang". "Sudah dipotong" mengembalikan jumlahnya ke yang siap dibagi; "Tidak jadi diganti"
 * hanya mengeluarkannya dari daftar. Kain penggantinya catatan lain (SD Gelaran, kartu mkulang di simpro-marker.js): ditawarkan sesudah tersimpan. */

function hsUCari_(id) {
  const m = PD_ML, a = m && m.ulang ? m.ulang : []; return a.filter(function (x) { return x.idQC === id; })[0] || pdData_("potong").baris.filter(function (b) { return b.kerja === "potongulang" && b.id === id; }).map(function (b) { return b.asli; })[0] || null;
}
function hsUBuka_(id) {
  const x = hsUCari_(id), k = "potongulang|" + id, l = FP_DRAF[k]; if (PD_ML && PD_ML.sibuk) return;
  if (l && (l.sibuk || l.gantung)) { if (l.gantung) l.pesan = { t: FP_PUTUS_JARING, galat: true }; pdMlBuka_(l); return; }
  if (!x) { pdKabar_("Cacat ini sudah tidak menunggu diganti. Daftarnya dimuat ulang."); pdMuatSumber_("potong", true); return; }
  pdMlBuka_(FP_DRAF[k] = { j: "potongulang", po: pdT_(x.idPurchaseOrder), x: x, tindak: "", isi: {}, lain: false, tgl: "", oleh: "", cat: "", kunci: rjdKunciKirimBaru_(), sibuk: "", gantung: false, kotor: false, jadi: null });
}
function hsUSebut_(x) { return pdT_(x.warna) || pdNama_(x.artikel, x.style).nama; }
function hsMenunggu_(m, boleh) {
  return !m.ulang.length ? "" : '<div class="fp-wr">' + fpWrh_("Menunggu dipotong ulang") + m.ulang.map(function (x) {
    return '<div class="fp-brs"><div><b>' + pdN_(x.pcs) + ' pcs ' + pdE_(hsUSebut_(x)) + '</b><small class="hs-uk">' + hsUk_(x.size) + '</small></div>' + (boleh ? fpTaut_("Catat", "hsUBuka", x.idQC, hsUSebut_(x)) : "") + '</div>';
  }).join("") + '</div>';
}
function hsUKartu_(m) {
  const x = m.x, n = pdNamaPO_(pdPO_(m.po), m.po).nama, g = { judul: "Potong ulang yang cacat", siapa: hsSiapa_(m.po), bd: "pd-form", kls: "hs-md" }, boleh = pdBoleh_("cutting"), jadi = m.tindak === "jadi", sejak = pdUmur_(x.sejak);
  if (m.jadi) return Object.assign(g, { isi: fpSelesai_(pdN_(m.jadi.total) + " pcs " + pdE_(n) + " siap dibagi ke line", (m.jadi.sisa ? pdN_(m.jadi.sisa) + " pcs lagi masih menunggu dipotong ulang. " : "") + (hsKainBisa_() ? "Kain penggantinya belum tercatat." : ""),
    (hsKainBisa_() ? pdTombol_("Catat kainnya", "hsKain", "", "pd-ut") : "") + pdTombol_("Selesai", "tutup", "")) });
  const isi = (boleh ? "" : fpLihatSaja_("cutting")) + '<div class="fp-wr">' + hsAtas_(x.pcs, "pcs " + pdE_(hsUSebut_(x)) + " cacat", '<span class="hs-uk">' + hsUk_(x.size) + '</span>' + (sejak === null ? "" : "sejak " + pdKapan_({ hari: sejak, tgl: x.sejak }))) + '</div>';
  if (!boleh) return Object.assign(g, { isi: isi });
  return Object.assign(g, { isi: isi + '<div id="hs-tny"><span class="fp-tnj">Penggantinya sudah dipotong?</span>' + hsSeg_("hsUJawab", "", [["jadi", "Sudah dipotong", "siap dibagi ke line"], ["batal", "Tidak jadi diganti", "jumlahnya berkurang"]], m.tindak, "fp-nsb hs-ujw", "Penggantinya sudah dipotong") + '</div>' +
      (!m.tindak ? "" : '<div><span class="pd-lbl">Berapa pcs, di size mana</span>' + fpKisi_("u", hsUUkuran_(x).map(function (s) { return { s: s }; }), m.isi, jadi ? "Sudah dipotong" : "Tidak jadi diganti", function (z) { return "dari " + pdN_(x.size[z.s]); }) + '</div>' +
        (jadi ? hsLain_(m) : hsFl_("Catatan", "cat", m.cat, 'type="text" maxlength="300" placeholder="boleh kosong"'))),
    kakiKls: m.tindak || m.sibuk ? "fp-tot" : "fp-kaki", kaki: !m.tindak && !m.sibuk ? fpBtn_("Simpan", "hsUSimpan", "", "pd-ut", true) : '<div>' + (jadi ? "Siap dibagi ke line" : "Tidak diganti") + '<br>' + hsH_("u", "hs-bsr") + ' pcs</div>' + pdTombolUtama_(m, "Simpan", "hsUSimpan") });
}
function hsUUkuran_(x) { return fpUkuranUrut_(Object.keys(x.size || {}).filter(function (s) { return Number(x.size[s]) > 0; })); }
function hsUQty_(m) { const q = {}; hsUUkuran_(m.x).forEach(function (s) { const n = fpAngka_(m, "u|" + s); if (n) q[s] = n; }); return q; }
function hsUHitung_(m) {
  const q = hsUQty_(m), h = document.querySelector('#pd-ml [data-hs-h="u"]'); if (h) h.textContent = pdN_(hsSum_(q));
  fpMerah_(Object.keys(q).filter(function (s) { return q[s] > m.x.size[s]; }).map(function (s) { return "u|" + s; }));
}
function hsUSimpan_() {
  const m = hsAktif_("potongulang"); if (!m || !m.tindak) return;
  const q = hsUQty_(m), lebih = Object.keys(q).filter(function (s) { return q[s] > m.x.size[s]; })[0], jadi = m.tindak === "jadi", tgl = jadi ? hsSalahTgl_(m) : null;
  if (!m.gantung) {
    if (!hsSum_(q)) return hsTolak_(m, "Isi berapa pcs, di size mana.", "fp-k-u-0");
    if (lebih) return hsTolak_(m, hsUSebut_(m.x) + " " + lebih + ": diisi " + pdN_(q[lebih]) + ", yang menunggu diganti " + pdN_(m.x.size[lebih]) + ".");
    if (tgl) return hsTolak_(m, tgl.t, tgl.id);
  }
  if (!pdSesi_()) return;
  m.sibuk = "Menyimpan..."; pdMlPesan_(""); pdMlGambar_();
  pdKirim_("simpanPotongUlang", { idPermintaan: m.kunci, idPurchaseOrder: m.po, idQC: m.x.idQC, tindak: m.tindak, sizeQty: q, tanggalPotong: jadi ? hsIso_(m) : spHariIniLokal_(), dipotongOleh: pdT_(m.oleh) || HS_OLEH, catatan: pdT_(m.cat) }).then(function (r) {
    m.sibuk = "";
    if (!r.h) { m.gantung = !!r.putus; pdMlGagal_(m, "Belum tersimpan", r.putus ? FP_PUTUS_JARING : pdT_(r.teks).replace(/ -- /g, ", ")); if (!r.putus) pdMuatSumber_("potong", true); return; }
    const n = Number(r.h.total) || 0, nama = pdNamaPO_(pdPO_(m.po), m.po).nama;
    m.gantung = m.kotor = false; m.pesan = null; delete FP_DRAF["potongulang|" + m.x.idQC]; hsTersimpan_(m.po);
    if (jadi && PD_ML === m) { m.jadi = { total: n, sisa: Number(r.h.sisa) || 0 }; pdMlGambar_(true); return; }
    if (PD_ML === m) pdMlTutup_();
    pdKabar_(jadi ? pdN_(n) + " pcs " + nama + " siap dibagi ke line." : pdN_(n) + " pcs " + nama + " tidak jadi diganti, dikeluarkan dari daftar potong ulang.");
  });
}
function hsKainBisa_() { return typeof FP_PO.gelar === "function" && pdBoleh_("gelar"); }
/** Kainnya dicatat di kartu Potong ulang (simpro-marker.js), yang membaca pemeriksaannya dari SP_RECUT_QC_GELARAN. */
function hsKain_() {
  const m = PD_ML; if (!m || m.j !== "potongulang" || !m.jadi || !hsKainBisa_()) return;
  window.SP_RECUT_QC_GELARAN = { idQC: m.x.idQC, afkir: m.jadi.total, po: m.po, warna: pdT_(m.x.warna) }; FP_PO.gelar(m.po);
}

/* ---------- sambungan ---------- */

/** Tautan masuk ?po=...&tab=cutting (halaman Cutting per roll): kartunya langsung terbuka. Dipanggil simpro-spk.js, sesudah haknya diketahui. */
function hsTautan_(po) { if (HS_ADA) setTimeout(function () { if (window.SP_TAB === "cutting" && pdT_(po)) hsBuka_(pdT_(po)); }, 0); }

if (HS_ADA) (function () {
  PD_KARTU.potong = hsKartu_; PD_KARTU.potong.hitung = hsHitung_; PD_KARTU.potongulang = hsUKartu_; PD_KARTU.potongulang.hitung = hsUHitung_;
  PD_KARTU.potong.segar = PD_KARTU.potongulang.segar = function (m) { if (!m.sibuk) pdMlGambar_(false, true); };
  const buka = function (m, c) { m.buka = c.id; return "hs-c" + c.id; }, satuSatu = function (f) { return function (v) { const m = PD_ML; return (m && m.j === "potongulang" ? hsUbah_(f, true, "potongulang") : hsUbah_(f, true))(v); }; };
  Object.assign(PD_AKSI, {
    hsBuka: hsBuka_, hsSimpan: hsSimpan_, hsUBuka: hsUBuka_, hsUSimpan: hsUSimpan_, hsKain: hsKain_,
    hsUlang: function () { const m = PD_ML; if (m && m.j === "potong" && !m.jalan) { hsMuat_(m); pdMlGambar_(); } },
    hsJawab: hsUbah_(function (m, v) {
      m.jwb = v === "1"; if (!m.jwb) return "";
      fpQMaster_(); if (!m.c.length) m.c.push(hsCBaru_()); if (!m.c.some(function (c) { return c.id === m.buka; })) m.buka = m.c[0].id;
      return "hs-c" + m.buka;
    }),
    hsKenapa: hsC_(function (c, v) { c.k = v; return "hs-c" + c.id; }), hsWrn: hsC_(function (c, v) { c.w = v; return "hs-c" + c.id; }), hsGanti: hsC_(function (c, v) { c.g = v; return ""; }),
    hsJenis: hsC_(function (c, v) { c.j = v; return v === FP_LAIN ? "hs-x-" + c.id : ""; }),
    hsCBuka: hsUbah_(function (m, id) { return buka(m, { id: id }); }, true),
    hsCBuang: hsUbah_(function (m, id) { hsBuang_(m, id); if (!m.c.length) { m.jwb = null; m.buka = ""; } else if (m.buka === id) m.buka = m.c[m.c.length - 1].id; return ""; }),
    hsCTambah: function () {
      const m = hsAktif_(); if (!m || !m.jwb) return;
      const k = hsKurang_(m); if (k) { m.buka = k.c; return hsTolak_(m, k.t, k.id); }
      const c = hsCBaru_(); m.c.push(c); m.pesan = null; m.kotor = true; fpGambar_(buka(m, c));
    },
    hsSendiri: hsUbah_(function (m, v) { m.sendiri = v === "1"; m.jwb = null; m.c = []; m.buka = ""; m.isi = {}; m.pulih = false; return ""; }, true),
    hsPenuh: hsUbah_(function (m, i) { const w = m.d.warna[i]; if (w) hsUkuran_(m, w, "lebih").forEach(function (s) { const k = "q" + w.k + "|" + s, n = (Number(w.order[s]) || 0) - (Number(w.dicatat[s]) || 0); if (pdT_(m.isi[k]) === "" && n > 0) m.isi[k] = String(n); }); return ""; }),
    hsKosong: hsUbah_(function (m) { Object.assign(m, hsBaru_(m.po), { d: m.d, ulang: m.ulang, sidik: m.sidik, urut: m.urut, jalan: m.jalan, sendiri: m.sendiri }); hsDrafSimpan_(m); return ""; }, true),
    hsLain: satuSatu(function (m) { m.lain = true; m.tgl = m.tgl || spHariIniLokal_(); return "hs-lain"; })   /* kotaknya digulirkan ke layar, tanpa kursor: di HP kursor di kotak tanggal langsung membuka kalender */,
    hsUJawab: hsUbah_(function (m, v) { m.tindak = v; hsUUkuran_(m.x).forEach(function (s) { if (pdT_(m.isi["u|" + s]) === "") m.isi["u|" + s] = String(m.x.size[s]); }); return ""; }, false, "potongulang")
  });
  /** Isian selain jumlah: "tgl", "oleh", "cat", atau ID catatan (cacat apa). Tidak menggambar ulang: pemilih tanggal di HP menutup kalau kotaknya diganti. */
  document.addEventListener("input", function (ev) {
    const t = ev.target, v = t && t.getAttribute ? t.getAttribute("data-hs") : null, m = v === null ? null : PD_ML; if (!m || (m.j !== "potong" && m.j !== "potongulang")) return;
    if (v === "tgl" || v === "oleh" || v === "cat") m[v] = t.value; else { const c = (m.c || []).filter(function (x) { return x.id === v; })[0]; if (!c) return; c.teks = t.value; }
    m.kotor = true; if (m.pesan) pdMlPesan_(""); if (m.j === "potong") hsDrafSimpan_(m);
  });
  pdJ_("potong").buka = "hsBuka"; pdJ_("potongulang").buka = "hsUBuka"; PD_TURUNAN.potong = ["potong", "bagi"];
  FP_PO.cutting = hsBuka_; FP_PANEL.cutting = ["hs-daftar", "potong", "sp-cut-ringkas", "Memuat yang sudah digelar...", "Semua yang sudah digelar sudah dicatat hasil potongnya."]; FP_PANEL_JENIS.cutting = ["potong", "potongulang"];
})();
