/* ============================================================
 * PINDAHKAN POTONGAN ANTAR LINE (21 Des 2026; Femri memilih opsi A dengan dua saran; butuh gs yang punya rute simpanPindahan)
 * ============================================================
 * Potongan yang sudah dipegang satu line dipindah ke satu atau beberapa line lain dalam sekali simpan, tanpa dikembalikan dulu lalu dibagi ulang.
 * Tombolnya di langkah Jahit rincian order (pdJalan_ di simpro-produksi.js memanggil piBaris_), kartunya PD_KARTU.pindah di #pd-ml, daftarnya
 * PD_KARTU.pindahan. Hanya dimuat di /p/produksi.html, SESUDAH simpro-bagi-line.js dan SEBELUM simpro-spk.js.
 *
 * Isian, draf, penjaga kiriman ulang, dan pengirimnya MILIK kartu Bagi ke Line (bl*_): kolamnya saja yang lain, yaitu sisa di tangan line asal
 * (rute getPotonganDiLine: sudah diterima, belum disetor). Server memeriksanya lagi di dalam kuncinya; satu line salah = tidak ada yang pindah.
 *
 * Keadaan kartu (m) = keadaan kartu Bagi ditambah: asal (ID line asal), kd ("" masih potongan, "1" sudah sebagian dijahit), sudah (bagian mana).
 * `tgl` satu untuk semua line; tanggal per line milik kartu Bagi tidak dipakai di sini.
 *
 * Kapan tombolnya tidak ada: servernya belum mengirim `pindahan` (gs lama), line-nya tidak memegang potongan yang sudah diterima, atau orangnya bukan
 * bagian yang membagi (hak tab "bagi", sama dengan pembagiannya).
 * Pindahan dibatalkan utuh selama belum diterima. Yang sudah diterima dipindahkan lagi, bukan dibatalkan.
 * Semua kelas berawalan pi-; gayanya di simpro-pindah-line.css. PENJAGA: uji/jalan258.py; servernya segmen GG di uji-gs.js. */

const PI_ADA = typeof BL_ADA !== "undefined" && BL_ADA;   // tanpa simpro-bagi-line.js kartunya tidak bisa dibuka: tombolnya pun tidak ditawarkan (pdJalan_)

function piDan_(a) { return a.length < 3 ? a.join(" dan ") : a.slice(0, -1).join(", ") + ", dan " + a[a.length - 1]; }
function piAsal_(m) { return pdT_(m.d && m.d.namaLine) || pdLine_(m.asal); }

/* ---------- di rincian order ---------- */

/** Tambahan di baris satu line pada langkah Jahit: ke mana potongannya pindah (menurut urutan pindahnya; server mengirim yang terbaru dulu), pindahan yang belum diterimanya, dan tombolnya (HP di bawah nama, laptop di sebelah Catat setoran). */
function piBaris_(po, x, pindahan) {
  const id = pdT_(x.idLine), ke = pindahan.filter(function (p) { return p.asal === id && Number(p.n) > 0; }), masuk = fpJumlah_(pindahan.filter(function (p) { return p.ke === id; }), function (p) { return p.belum; });
  const boleh = pdBoleh_("bagi") && (Number(x.diLine) || 0) - (Number(x.belumTerima) || 0) > 0, v = po + "|" + id;
  return { ket: (ke.length ? '<br>' + pdN_(fpJumlah_(ke, function (p) { return p.n; })) + ' pcs dipindahkan ke ' + piDan_(pdUnik_(ke.map(function (p) { return pdE_(p.namaKe); }).reverse())) : "") + (masuk > 0 ? '<br><span class="pd-kun">' + pdN_(masuk) + ' pcs pindahan belum diterima line</span>' : ""),
    bawah: boleh && !pdLebar_() ? '<div class="pi-tt">' + fpTaut_("Pindahkan", "piBuka", v, "potongan " + (x.namaLine || id)) + '</div>' : "", tombol: boleh && pdLebar_() ? pdTombol_('Pindahkan<span class="pd-sr"> potongan ' + pdE_(x.namaLine || id) + '</span>', "piBuka", v, "pd-kc") : "" };
}

/* ---------- kartu Pindahkan potongan ---------- */

function piJadiHtml_(m) {
  const J = m.jadi, ada = J.jatah.filter(function (x) { return Number(x.kini) > 0; }), semua = ada.map(function (x) { return x.idLine + "~"; }).join(","), ket = function (x, i) {
    if (i) return Number(x.dulu) > 0 ? "tadinya " + pdN_(x.dulu) + ", tambah " + pdN_(x.kini - x.dulu) : "baru, dapat " + pdN_(x.kini);
    return "tadinya " + pdN_(x.dulu) + (Number(x.diTangan) > 0 ? ", masih di tangan " + pdN_(x.diTangan) : Number(x.kini) > 0 ? ", sisanya sudah disetor semua" : ", sudah dipindahkan semua");
  };
  return { isi: fpSelesai_(pdN_(J.total) + " pcs dipindahkan", "Dari " + pdE_(J.asal) + " ke " + (J.line.length === 1 ? pdE_(J.line[0].namaLine) : J.line.length + " line") + ". Berikutnya line penerima konfirmasi terima, seperti pembagian biasa.") +
      (J.beda ? '<p class="pd-cttn pd-kotak bl-ctt"><span><b>Yang tersimpan adalah kiriman yang pertama.</b> Perubahan sesudahnya tidak ikut, jadi cocokkan dengan daftar ini.</span></p>' : "") +
      fpBlok_("Jatah sekarang", "", J.jatah.map(function (x, i) { return '<div class="fp-brs"><span><b>' + pdE_(x.namaLine) + '</b><small>' + ket(x, i) + '</small></span><span class="bl-akh"><b class="pd-num">' + pdN_(x.kini) + ' pcs</b>' + (Number(x.kini) > 0 ? blSpk_(m, x.idLine, "", x.namaLine) : "") + '</span></div>'; }).join("")),
    kaki: (ada.length ? '<a class="pd-btn" href="/p/cetak.html?jenis=spk&amp;id=' + encodeURIComponent(m.po) + '&amp;semua=' + encodeURIComponent(semua) + '" rel="noopener" target="_blank">Cetak ' + (ada.length > 1 ? ada.length + " " : "") + 'SPK</a>' : "") + pdTombol_("Selesai", "tutup", "", "pd-ut") };
}
/** Saran kedua: potongan yang sudah dijahit sebagian boleh pindah, asal disebut bagian mananya. Bayaran line asal sengaja tidak dihitung di mana pun. */
function piKeadaan_(m) {
  return '<div class="pi-kd"><span class="pd-lbl">Keadaan potongannya</span><div aria-label="Keadaan potongannya" class="pd-seg" role="group">' + [["", "Masih potongan", "belum dijahit"], ["1", "Sudah sebagian", "ada yang dijahit"]].map(function (t) {
    return '<button aria-pressed="' + (m.kd === t[0]) + '" data-pd="piKd" data-v="' + t[0] + '" id="pi-kd-' + t[0] + '" type="button">' + t[1] + '<small>' + t[2] + '</small></button>';
  }).join("") + '</div>' + (m.kd ? '<label class="pd-fl"><span>Sudah dikerjakan apa</span><input autocomplete="off" data-bl="sudah" id="pi-sudah" maxlength="120" placeholder="Misalnya bahu dan samping" type="text" value="' + pdE_(m.sudah) + '"></label>' +
    '<p class="pd-cttn pd-kotak"><span>Bayaran ' + pdE_(piAsal_(m)) + ' untuk bagian yang sudah dikerjakan tidak terhitung otomatis. Atur manual.</span></p>' : "") + '</div>';
}
function piKartu_(m) {
  const n = pdNamaPO_(pdPO_(m.po), m.po), g = { judul: "Pindahkan potongan", siapa: pdE_(n.nama) + ' &#183; ' + fpNoPO_(m.po, n.nama), bd: "pd-form", kls: "bl-md", kakiKls: "fp-kaki" }, isi = function (h, o) { return Object.assign(g, { isi: h }, o || {}); };
  if (m.jadi) return isi("", piJadiHtml_(m));
  if (!m.d) return isi(m.galat ? pdUlangHtml_(m.galat, "blUlang", "") : spMuatHtml_("Memuat sisa di line..."), { kakiKls: "" });
  const asal = pdE_(piAsal_(m)), siap = blSiap_(m), pegang = Number(m.d.pegang) || 0, setor = Number(m.d.disetor) || 0, tunggu = Number(m.d.belumDiterima) || 0, atas = blCatatan_(m) + (m.galat ? pdUlangHtml_(m.galat, "blUlang", "") : ""), tutup = { kaki: pdTombol_("Tutup", "tutup", "") };
  if (!siap) return isi(atas + pdKosong_("Tidak ada yang bisa dipindahkan", tunggu ? asal + " belum mengonfirmasi terima " + pdN_(tunggu) + " pcs. Sesudah diterima, potongannya bisa dipindahkan." : "Semua potongan yang diterima " + asal + " sudah disetor atau sudah dipindahkan."), tutup);
  if (!pdBoleh_("bagi")) return isi(atas + blLihat_(m, "Masih di " + asal), tutup);
  const dari = '<div class="fp-wr pi-dari"><span><small>Dari</small><b>' + asal + '</b><small>' + (setor > 0 ? "sudah disetor " + pdN_(setor) + " dari " + pdN_(pegang) + " pcs" : "memegang " + pdN_(pegang) + " pcs, belum ada yang disetor") + '</small>' + (tunggu ? '<small>' + pdN_(tunggu) + ' pcs lagi belum diterimanya</small>' : "") + '</span><span><small>Bisa dipindah</small><b class="pd-num">' + pdN_(siap) + '</b></span></div>';
  if (m.pilih) return isi(atas + dari + blPilihLine_(m), { kaki: (m.ln.length ? pdTombol_("Kembali", "blBatalPilih", "") : "") + fpBtn_(m.mau.length ? "Isi jumlah " + m.mau.length + " line" : "Pilih line dulu", "blLanjut", "", "pd-ut", !m.mau.length) });
  const L = pdLebar_() && blBisa_(m).every(function (y) { return y.sz.length <= BL_KOLOM_MAKS; }), tambah = pdTombol_(pdIkon_("tambah", 16) + "Tambah line", "blPilih", "", L ? "" : "bl-pjg"), tgl = '<div class="bl-tgb"><span class="pd-lbl">Tanggal pindah</span>' + blPilTgl_(m, "blTgl", "", "Tanggal pindah") + '</div>';
  return isi(atas + (L ? dari + blTabel_(m) + piKeadaan_(m) + '<div class="bl-kkb">' + tgl + tambah + '</div>'
    : '<div class="fp-sel3 pi-sel3"><div>' + asal + '<b>' + pdN_(siap) + '</b></div><div>Dipindah' + blH_("tot", "bl-bsr") + '</div><div>Tetap' + blH_("sis", "bl-bsr") + '</div></div>' + blKartuLine_(m) + tambah + piKeadaan_(m) + tgl),
    { kls: "bl-md" + (L ? " bl-lebar" : ""), kakiKls: "fp-tot", kaki: (L ? '<div>Dipindah ' + blH_("tot", "bl-bsr") + '</div><div>Tetap di ' + asal + ' ' + blH_("sis", "bl-bsr") + '</div>' : '<div>Dipindah<br>' + blH_("tot", "bl-bsr") + ' pcs</div>') + pdTombolUtama_(m, "Pindahkan ke " + m.ln.length + " line", "piSimpan") });
}
/** -> { t: pesan, l: line yang perlu dibuka, id: kotak yang mendapat kursor } | null */
function piSalah_(m) {
  const x = blLebih_(m)[0], asal = piAsal_(m); if (x) return { t: (blBisa_(m).length > 1 ? blSebut_(x.y) + " " : "") + x.s + ": diisi " + pdN_(x.n) + ", padahal di " + asal + " tinggal " + pdN_(x.y.sisa[x.s]) + "." + (Number(m.d.disetor) > 0 ? " Yang lain sudah disetor." : "") };
  const k = m.ln.filter(function (l) { return !blQtyLine_(m, l); })[0]; if (k) return { t: blNama_(m, k.id) + (k.auto ? " tidak kebagian: sisanya sudah habis." : " belum diisi."), l: k };
  if (m.kd && !pdT_(m.sudah)) return { t: "Isi dulu bagian mana yang sudah dikerjakan.", id: "pi-sudah" };
  const iso = blIso_(m); return !iso ? { t: "Pilih dulu tanggal pindahnya.", id: "bl-d-" } : iso > spHariIniLokal_() ? { t: "Tanggal pindahnya paling lambat hari ini.", id: "bl-d-" } : null;
}
function piSimpan_() {
  const m = blAktif_(); if (!m || m.j !== "pindah" || m.pilih) return;
  if (!pdBoleh_("bagi")) return blTolak_(m, "Pemindahan potongan diisi bagian PPIC.");
  const x = m.gantung ? null : piSalah_(m); if (x) { if (x.l) blBukaLine_(m, x.l); return blTolak_(m, x.t, x.id || (x.l ? "bl-l-" + x.l.id : "")); }
  if (!pdSesi_()) return;
  blKirim_(m, "simpanPindahan", { idLineAsal: m.asal, tanggalPindah: blIso_(m), sudahDikerjakan: m.kd ? pdT_(m.sudah) : "" }, "Potongannya belum dipindahkan", function (h) {
    const total = Number(h.totalQty) || 0, line = h.line || [], asal = pdT_(h.namaAsal) || piAsal_(m);
    return { total: total, line: line, asal: asal, jatah: h.jatah || [], beda: !!h.beda, kabar: pdN_(total) + " pcs dipindahkan dari " + asal + "." };
  });
}

/* ---------- kartu Pindahan yang tercatat ---------- */

function piTercatat_(m) {
  const n = pdNamaPO_(pdPO_(m.po), m.po), X = pdBagianPO_(m.po, "rantai"), a = X.d && X.d.pindahan, g = { judul: "Pindahan yang tercatat", siapa: pdE_(n.nama) + ' &#183; ' + fpNoPO_(m.po, n.nama), bd: "pd-form", kaki: pdTombol_("Tutup", "tutup", "") };
  if (!a) return Object.assign(g, { isi: X.galat ? pdUlangHtml_(X.galat, "ulangRinci", "rantai|" + m.po) : spMuatHtml_("Memuat pindahan...") });
  if (!a.length) return Object.assign(g, { isi: pdKosong_("Belum ada yang dipindahkan", "Potongan yang dipindah antar line di order ini muncul di sini.") });
  return Object.assign(g, { isi: '<div class="fp-wr">' + a.map(function (x) {
    const n = Number(x.n) || 0, belum = Number(x.belum) || 0, beda = Number(x.selisih) || 0, asal = pdE_(x.namaAsal);
    return '<div class="fp-brs"><span><b>' + asal + ' ke ' + pdE_(x.namaKe) + '</b><small>' + [pdE_(pdTgl_(x.tanggal)) || "tanpa tanggal", belum <= 0 ? "sudah diterima line" : belum === n ? '<span class="pd-kun">belum diterima line</span>' : '<span class="pd-kun">' + pdN_(belum) + ' pcs belum diterima line</span>',
      beda < 0 ? "kurang " + pdN_(-beda) + " tetap di " + asal : beda > 0 ? "lebih " + pdN_(beda) + " dari yang dicatat" : "", x.sudah ? "sudah dijahit " + pdE_(x.sudah) : ""].filter(Boolean).join(", ") + '</small><span class="pi-lk">' + (n > 0 ? blSpk_(m, x.ke, "", x.namaKe) : "") +
      (x.bisaBatal && pdBoleh_("bagi") ? fpTaut_("Batalkan", "piBatal", x.id, asal + " ke " + pdT_(x.namaKe)) : "") + '</span></span><b class="pd-num">' + pdN_(n) + ' pcs</b></div>';
  }).join("") + '</div><p class="pd-lun">Yang dibatalkan kembali jadi jatah line asalnya. Yang sudah diterima line tidak bisa dibatalkan, tapi bisa dipindahkan lagi.</p>' });
}
function piBatal_(id) {
  const m = PD_ML, X = m && m.j === "pindahan" ? pdBagianPO_(m.po, "rantai").d : null, x = X && (X.pindahan || []).filter(function (p) { return p.id === id; })[0];
  if (x && x.bisaBatal && pdBoleh_("bagi")) blTanyaBatal_({ po: m.po, id: id, nama: pdT_(x.namaKe), n: x.n, iso: x.tanggal, dari: pdT_(x.namaAsal) }, function () { pdMuatPO_(m.po); });
}

/* ---------- sambungan ---------- */

if (PI_ADA) (function () {
  PD_KARTU.pindah = piKartu_; PD_KARTU.pindah.hitung = blHitung_; PD_KARTU.pindah.segar = PD_KARTU.bagi.segar;
  PD_KARTU.pindahan = piTercatat_; PD_KARTU.pindahan.segar = function (m, apa, v, b) { if (apa === "po" && v === m.po && b === "rantai") pdMlGambar_(false, true); };
  Object.assign(PD_AKSI, {
    piBuka: function (v) { const i = v.lastIndexOf("|"); if (i > 0) blBukaKartu_(Object.assign(blBaru_(v.slice(0, i)), { j: "pindah", asal: v.slice(i + 1) })); },
    piKd: blUbah_(function (m, v) { m.kd = v; return v ? "pi-sudah" : ""; }),
    piSimpan: piSimpan_, piBatal: piBatal_,
    piDaftar: function (po) { pdMlBuka_({ j: "pindahan", po: po }); }
  });
})();
