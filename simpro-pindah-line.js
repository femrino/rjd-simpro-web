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
 *
 * 30 Des 2026 (Femri: "Ya, buatkan peringatan pemindahan kembar"; butuh gs >= @591): pemindahan yang isinya sama persis dan sudah tercatat di hari yang sama
 * ditanyakan dulu, "Potongan yang sama?" (piTanyaKembar_). Yang memeriksa server, di dalam kuncinya: catatan orang lain bisa masuk sesudah kartu ini dibuka.
 * Server lama mengabaikan `kembar` dan langsung menyimpan.
 *
 * 22 Des 2026 (Femri: "Ya, bangun tombol Pindah/Setor dan pilihan proses sekaligus"; butuh gs yang punya rute getProsesPindahan):
 *   - HP bagian PPIC: Pindah dan Setor dua tombol kecil berdampingan di sebelah nama line (piBaris_). Laptop dan HP bagian jahit tidak berubah.
 *   - "Sudah sebagian": pilih proses jahit terakhir yang sudah selesai dari pecah proses artikelnya; proses sebelumnya ikut terhitung selesai, yang lompat
 *     diatur satu-satu. Artikel tanpa pecah proses, atau daftarnya gagal dimuat: isian bebas seperti sebelumnya. Yang tersimpan tetap satu teks di
 *     "Sudah Dikerjakan" (piSudahTeks_), jadi pembaca lama (SPK, antrean line penerima, Pindahan yang tercatat) tidak perlu berubah.
 * Semua kelas berawalan pi-; gayanya di simpro-pindah-line.css. PENJAGA: uji/jalan258.py; servernya segmen GG di uji-gs.js. */

const PI_ADA = typeof BL_ADA !== "undefined" && BL_ADA;   // tanpa simpro-bagi-line.js kartunya tidak bisa dibuka: tombolnya pun tidak ditawarkan (pdJalan_)

function piDan_(a) { return a.length < 3 ? a.join(" dan ") : a.slice(0, -1).join(", ") + ", dan " + a[a.length - 1]; }
function piAsal_(m) { return pdT_(m.d && m.d.namaLine) || pdLine_(m.asal); }

/* ---------- di rincian order ---------- */

/** Tombol kecil di HP: ikon dan kata pendek; namanya yang utuh untuk pembaca layar. */
function piIk_(ikon, kata, aksi, v, label) { return '<button aria-label="' + pdE_(label) + '" class="pd-btn pd-kc pi-ik" data-pd="' + aksi + '" data-v="' + pdE_(v) + '" type="button">' + pdIkon_(ikon, 16, 2.2) + '<span aria-hidden="true">' + kata + '</span></button>'; }
/**
 * Tambahan di baris satu line pada langkah Jahit: ke mana potongannya pindah (menurut urutan pindahnya; server mengirim yang terbaru dulu), pindahan yang belum
 * diterimanya, dan tombolnya. Laptop: "Pindahkan" di sebelah "Catat setoran". HP bagian PPIC (opsi 1A, 22 Des 2026): Pindah dan Setor kecil berdampingan di
 * sebelah nama line; `setor` menggantikan tombol Catat setoran milik pdJalan_, `kls` menyusun barisnya jadi dua tingkat. Sebelum itu Pindahkan berupa tautan
 * di bawah nama dan Catat setoran tombol lebar di kanannya: di HP 390 px keterangannya terjepit jadi tiga baris. HP bagian jahit (tanpa hak bagi) tidak berubah.
 */
function piBaris_(po, x, pindahan) {
  const id = pdT_(x.idLine), ke = pindahan.filter(function (p) { return p.asal === id && Number(p.n) > 0; }), masuk = fpJumlah_(pindahan.filter(function (p) { return p.ke === id; }), function (p) { return p.belum; });
  const boleh = pdBoleh_("bagi") && (Number(x.diLine) || 0) - (Number(x.belumTerima) || 0) > 0, v = po + "|" + id, nama = pdT_(x.namaLine) || id;
  const ket = (ke.length ? '<br>' + pdN_(fpJumlah_(ke, function (p) { return p.n; })) + ' pcs dipindahkan ke ' + piDan_(pdUnik_(ke.map(function (p) { return pdE_(p.namaKe); }).reverse())) : "") + (masuk > 0 ? '<br><span class="pd-kun">' + pdN_(masuk) + ' pcs pindahan belum diterima line</span>' : "");
  if (pdLebar_() || !pdBoleh_("bagi")) return { ket: ket, bawah: "", tombol: boleh ? pdTombol_('Pindahkan<span class="pd-sr"> potongan ' + pdE_(nama) + '</span>', "piBuka", v, "pd-kc") : "" };
  const tombol = boleh ? piIk_("pindah", "Pindah", "piBuka", v, "Pindahkan potongan " + nama) : "", setor = pdBoleh_("setor") ? piIk_("tambah", "Setor", "setor", v, "Catat setoran " + nama) : "";
  return { ket: ket, bawah: "", tombol: tombol, setor: setor, kls: tombol || setor ? "pi-kb" : "" };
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
/**
 * Saran kedua: potongan yang sudah dijahit sebagian boleh pindah, asal disebut bagian mananya. Bayaran line asal sengaja tidak dihitung di mana pun.
 * Sejak 22 Des 2026 bagian mananya dipilih dari pecah proses (piPpBlok_); isian bebas hanya untuk artikel tanpa pecah proses, atau kalau daftarnya gagal dimuat.
 */
function piKeadaan_(m) {
  const seg = '<div class="pi-kd"><span class="pd-lbl">Keadaan potongannya</span><div aria-label="Keadaan potongannya" class="pd-seg" role="group">' + [["", "Masih potongan", "belum dijahit"], ["1", "Sudah sebagian", "ada yang dijahit"]].map(function (t) {
    return '<button aria-pressed="' + (m.kd === t[0]) + '" data-pd="piKd" data-v="' + t[0] + '" id="pi-kd-' + t[0] + '" type="button">' + t[1] + '<small>' + t[2] + '</small></button>';
  }).join("") + '</div>';
  if (!m.kd) return seg + '</div>';
  const X = piResep_(m), bebas = piBebas_(m, X), h = X.R.length === 1 && !bebas ? piPpHitung_(X.R[0], m.pp[X.R[0].k]) : null;
  const sebab = m.ppGalat ? pdUlangHtml_(m.ppGalat.split("\n")[0] + " Sementara ditulis saja.", "piProsesUlang", "")
    : '<p class="pi-pp-tanpa">' + (X.R.length ? pdE_(piDan_(X.tanpa.map(function (b) { return b.nama; }))) : X.tanpa.length > 1 ? "Artikelnya" : "Artikel ini") + ' belum punya pecah proses, jadi ditulis saja.</p>';
  return seg + X.R.map(function (r, ri) { return piPpBlok_(m, r, ri, X.R.length + X.tanpa.length > 1); }).join("")
 + (m.ppMuat ? '<p class="pi-pp-tanpa" role="status">Memuat proses jahit...</p>' : "") +
    (bebas ? sebab + '<label class="pd-fl"><span>' + (X.R.length ? "Yang lain sudah dikerjakan apa" : "Sudah dikerjakan apa") + '</span><input autocomplete="off" data-bl="sudah" id="pi-sudah" maxlength="120" placeholder="Misalnya bahu dan samping" type="text" value="' + pdE_(m.sudah) + '"></label>' : "") +
    '<p class="pd-cttn pd-kotak"><span>Bayaran ' + pdE_(piAsal_(m)) + ' untuk ' + (h && h.n && h.persen !== null ? "±" + h.persen + "% waktu jahit" : "bagian") + ' yang sudah dikerjakan tidak terhitung otomatis. Atur manual.</span></p></div>';
}
function piKartu_(m) {
  if (m.d && m.kd && !m.jadi) { piPpRapikan_(m); piProsesMuat_(m); }   // juga kartu yang dibuka dari draf dengan "Sudah sebagian"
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
  if (m.kd && !piSudahTeks_(m)) {
    const X = piResep_(m);
    return m.ppMuat ? { t: "Daftar proses jahitnya masih dimuat. Tunggu sebentar.", id: "pi-kd-1" } : X.R.length ? { t: "Pilih dulu sampai proses mana yang sudah dikerjakan.", id: "pi-pp-0" } : { t: "Isi dulu bagian mana yang sudah dikerjakan.", id: "pi-sudah" };
  }
  const iso = blIso_(m); return !iso ? { t: "Pilih dulu tanggal pindahnya.", id: "bl-d-" } : iso > spHariIniLokal_() ? { t: "Tanggal pindahnya paling lambat hari ini.", id: "bl-d-" } : null;
}
function piSimpan_() {
  const m = blAktif_(); if (!m || m.j !== "pindah" || m.pilih) return;
  if (!pdBoleh_("bagi")) return blTolak_(m, "Pemindahan potongan diisi bagian PPIC.");
  const x = m.gantung ? null : piSalah_(m); if (x) { if (x.l) blBukaLine_(m, x.l); return blTolak_(m, x.t, x.id || (x.l ? "bl-l-" + x.l.id : "")); }
  if (!pdSesi_()) return;
  blKirim_(m, "simpanPindahan", { idLineAsal: m.asal, tanggalPindah: blIso_(m), sudahDikerjakan: piSudahTeks_(m), kembar: m.kembar || [] }, "Potongannya belum dipindahkan", function (h) {
    const total = Number(h.totalQty) || 0, line = h.line || [], asal = pdT_(h.namaAsal) || piAsal_(m);
    return { total: total, line: line, asal: asal, jatah: h.jatah || [], beda: !!h.beda, kabar: pdN_(total) + " pcs dipindahkan dari " + asal + "." };
  }, function (j) { return piTanyaKembar_(m, j.tanyaKembar); });
}
/**
 * "Potongan yang sama?" (30 Des 2026): isi yang sama persis sudah dicatat dipindahkan hari itu, biasanya oleh orang lain. Belum ada yang ditulis server; form
 * pindahannya tetap terbuka di belakang kartu ini.
 *   potongan itu    seluruhnya kembar -> isiannya dibuang, tidak disimpan. Sebagian saja -> kembali ke form; yang mana yang dikeluarkan ditentukan orangnya.
 *                   Tidak dikosongkan sendiri: line yang mengambil sisanya akan diam-diam bertambah sebanyak itu.
 *   potongan lain   isian dan ID Permintaan yang sama dikirim lagi, nomor yang sudah dijawab ikut (m.kembar), jadi tidak ditanyakan dua kali
 * t = { catatan: [{ id, idLine, namaLine, pcs, isi: [{ style, warna, size }], oleh, tanggal, hari, jam, diterima }], pcs, semua }. -> true = kartunya dibuka.
 */
function piTanyaKembar_(m, t) {
  const C = (t && t.catatan) || []; if (!C.length) return false;
  const total = blTotal_(m), pcs = Number(t.pcs) || 0, n = pdNamaPO_(pdPO_(m.po), m.po), kini = spHariIniLokal_(), siapa = function (x) { return pdT_(x.oleh) || "orang lain"; };
  const kapan = function (x) { return (x.hari === kini ? "hari ini" : pdTgl_(x.hari)) + (pdT_(x.jam) ? " pukul " + pdT_(x.jam) : ""); };
  let jawab = "";
  const el = rjdKartu_({ id: "pi-kb-kartu", judul: "Potongan yang sama?", utama: true, tombol: "Lanjut", tidak: "Kembali ke form",
    siapa: "<b>" + pdE_(n.nama) + "</b> &#183; dari " + pdE_(piAsal_(m)) + "<br>" + pdE_(m.po), ket: "Pemindahan yang isinya sama persis sudah tercatat:",
    periksa: function () { return jawab ? "" : "Jawab dulu: potongan yang sama atau bukan?"; },
    kirim: function () {
      if (jawab === "lain") { m.kembar = (m.kembar || []).concat(C.map(function (x) { return x.id; })); piSimpan_(); }
      else if (t.semua) {
        delete FP_DRAF[blSimpul_(m)]; try { sessionStorage.removeItem(blKunciDraf_(m)); } catch (e) { /* mode privat */ }
        pdMlTutup_(); blTersimpan_(m.po); pdKabar_("Tidak disimpan lagi. " + pdN_(pcs) + " pcs itu sudah dicatat " + siapa(C[0]) + " " + kapan(C[0]) + ".");
      } else pdMlPesan_("Keluarkan dulu yang sudah tercatat: " + C.map(function (x) { return pdN_(x.pcs) + " pcs ke " + pdT_(x.namaLine); }).join(", ") + ". Lalu simpan sisanya.", true);
      return Promise.resolve(true);
    } });
  qcTjKotak_(el, C.map(function (x) {
    return "<b>" + pdN_(x.pcs) + " pcs</b> ke " + pdE_(x.namaLine) + "<br>" + (x.isi || []).map(function (y) { return pdE_([y.style, y.warna].map(pdT_).filter(Boolean).join(" ")) + " (" + fpKmsSizeTeks_(y.size || {}) + ")"; }).join(", ") +
      "<br>Dicatat " + pdE_(siapa(x)) + " " + pdE_(kapan(x)) + (x.tanggal && x.tanggal !== x.hari ? ", tanggal pindah " + pdTgl_(x.tanggal) : "") + ", " + (x.diterima ? "sudah" : "belum") + " diterima";
  }), t.semua ? pdN_(total) + " pcs yang sekarang potongan itu juga?" : "Dari " + pdN_(total) + " pcs yang sekarang, " + pdN_(pcs) + " pcs potongan itu juga?",
    t.semua ? "tidak disimpan lagi" : "dikeluarkan dulu dari isian", pdN_(total) + " pcs tetap dipindahkan", function (j) { jawab = j; });
  return true;
}

/* ---------- proses jahit yang sudah dikerjakan (opsi 2A, 22 Des 2026) ---------- */

/**
 * Pecah proses divisi Sewing per barang, sekali per halaman: kunci piK_ -> [{ nama, detik|null }], atau null = artikelnya belum punya pecah proses.
 * Dimuat (rute getProsesPindahan, baca saja) baru waktu "Sudah sebagian" dipilih: sheetnya dibaca utuh 2-4 detik, kartu Pindahkan tidak menunggu itu.
 * Pilihan kartu ada di m.pp: kunci -> { s: nomor urut proses yang selesai (mulai 0), satu: daftar centang terbuka, n: jumlah proses waktu dipilih }.
 * n dicocokkan lagi sesudah dimuat: resep yang berubah panjang sejak draf disimpan membuang pilihannya, bukan menunjuk proses yang lain.
 * Persen waktu jahit hanya disebut kalau SEMUA proses resepnya sudah diukur (CT 1 detik di resep = belum diukur, dikirim null oleh server).
 */
const PI_RESEP = {};
function piK_(b) { return [b.brand, b.artikel, b.style].map(function (x) { return pdT_(x).toLowerCase().replace(/\s+/g, " "); }).join("|"); }
/** Barang yang masih ada di tangan line asal, sekali per brand|artikel|style. Nama tampilnya style; yang kembar ditambah artikelnya. */
function piBarang_(m) {
  const a = [], ada = {};
  ((m.d && m.d.baris) || []).forEach(function (b) {
    const k = piK_(b); if (ada[k] || !(fpJumlah_(Object.keys(b.sisa || {}), function (s) { return b.sisa[s]; }) > 0)) return;
    ada[k] = true; a.push({ k: k, brand: b.brand, artikel: b.artikel, style: b.style, nama: pdT_(b.style) || pdT_(b.artikel) });
  });
  a.forEach(function (x) { if (a.filter(function (y) { return y.nama === x.nama; }).length > 1) x.nama = pdT_(x.artikel) + " " + pdT_(x.style); });
  return a;
}
/** -> { R: [{ k, nama, daftar }] yang punya pecah proses, tanpa: barang yang tidak punya atau belum termuat, belum: yang belum pernah diminta } */
function piResep_(m) {
  const B = piBarang_(m), R = [], tanpa = [];
  B.forEach(function (b) { const d = PI_RESEP[b.k]; if (d && d.length) R.push({ k: b.k, nama: b.nama, daftar: d }); else tanpa.push(b); });
  return { R: R, tanpa: tanpa, belum: B.filter(function (b) { return !Object.prototype.hasOwnProperty.call(PI_RESEP, b.k); }) };
}
/** Kotak isian bebas: ada barang tanpa pecah proses, atau daftarnya gagal dimuat. Selama memuat tidak tampak. */
function piBebas_(m, X) { return !m.ppMuat && (!!m.ppGalat || X.tanpa.length > 0); }
function piProsesMuat_(m) {
  if (!m.d || m.kd !== "1" || m.ppMuat || m.ppGalat) return;
  const perlu = piResep_(m).belum; if (!perlu.length) return;
  m.ppMuat = true;
  pdBaca_("getProsesPindahan", { barang: perlu.map(function (b) { return { brand: b.brand, artikel: b.artikel, style: b.style }; }) }).then(function (d) {
    (Array.isArray(d.proses) ? d.proses : []).forEach(function (r) {
      const daftar = (r && Array.isArray(r.daftar) ? r.daftar : []).map(function (x) { const n = Number(x && x.detik); return { nama: pdT_(x && x.nama), detik: n > 0 ? n : null }; }).filter(function (x) { return x.nama; }).slice(0, 80);
      if (daftar.length) PI_RESEP[piK_(r)] = daftar;
    });
    perlu.forEach(function (b) { if (!Object.prototype.hasOwnProperty.call(PI_RESEP, b.k)) PI_RESEP[b.k] = null; });
  }, function (e) { m.ppGalat = spPesanGalat_(e, "Daftar proses jahit"); }).then(function () {
    m.ppMuat = false; piPpRapikan_(m);
    if (PD_ML === m && !m.sibuk) pdMlGambar_(false, true);
  });
}
function piPpRapikan_(m) {
  m.pp = m.pp && typeof m.pp === "object" ? m.pp : {};
  Object.keys(m.pp).forEach(function (k) {
    const d = PI_RESEP[k], p = m.pp[k]; if (d === undefined) return;   // belum termuat: pilihannya ditunggu, bukan dibuang
    if (!d || !p || !Array.isArray(p.s) || p.n !== d.length) { delete m.pp[k]; return; }
    p.s = p.s.map(Number).filter(function (i, j, a) { return i >= 0 && i < d.length && Math.floor(i) === i && a.indexOf(i) === j; }).sort(function (a, b) { return a - b; });
  });
}
/** -> { n, i: nomor urut terpilih, k: berapa yang berurutan dari proses pertama, persen: null kalau ada proses yang belum diukur, akhir: proses terakhir kalau semuanya berurutan, selain itu -1 } */
function piPpHitung_(r, p) {
  const D = r.daftar, i = ((p && p.s) || []).filter(function (x) { return x >= 0 && x < D.length; }).sort(function (a, b) { return a - b; });
  let k = 0; while (k < i.length && i[k] === k) k++;
  const total = D.every(function (x) { return x.detik > 0; }) ? fpJumlah_(D, function (x) { return x.detik; }) : 0;
  return { n: i.length, i: i, k: k, persen: total ? Math.round(100 * fpJumlah_(i, function (x) { return D[x].detik; }) / total) : null, akhir: i.length && k === i.length ? k - 1 : -1 };
}
/** Yang dikirim sebagai "Sudah Dikerjakan" (satu teks, server memotongnya di 300 huruf): pilihan tiap barang, lalu isian bebas kalau kotaknya tampak. */
function piSudahTeks_(m) {
  if (!m.kd) return "";
  const X = piResep_(m), banyak = X.R.length + X.tanpa.length > 1, a = X.R.map(function (r) {
    const h = piPpHitung_(r, m.pp[r.k]); if (!h.n) return "";
    const lain = h.i.slice(h.k).map(function (x) { return r.daftar[x].nama; }), juga = lain.join(", ").length > 120 ? lain.length + (h.k ? " proses lain" : " proses") : lain.join(", ");
    return (banyak ? r.nama + ": " : "") + (h.k ? "sampai " + r.daftar[h.k - 1].nama + (lain.length ? ", juga " + juga : "") : juga) + (h.persen === null ? "" : ", ±" + h.persen + "% waktu jahit");
  });
  if (piBebas_(m, X) && pdT_(m.sudah)) a.push((X.R.length ? piDan_(X.tanpa.map(function (b) { return b.nama; })) + ": " : "") + pdT_(m.sudah));   // dua artikel, satu tanpa pecah proses: isian bebasnya milik yang itu
  return a.filter(Boolean).join("; ").slice(0, 300);
}
/** Satu barang: tombol pilihan dengan daftar melayang di bawahnya, ringkasannya, dan daftar centang kalau prosesnya lompat. */
function piPpBlok_(m, r, ri, banyak) {
  const p = m.pp[r.k], h = piPpHitung_(r, p), buka = m.ppBuka === r.k, satu = !!(p && p.satu), pilih = function (i) { return h.i.indexOf(i) !== -1; };
  const label = !h.n ? '<span class="pi-pp-kosong">Pilih proses terakhir yang selesai</span>' : h.akhir !== -1 ? '<span><i>' + (h.akhir + 1) + '</i> ' + pdE_(r.daftar[h.akhir].nama) + '</span>'
 : '<span>' + h.n + ' proses dipilih satu-satu</span>';
  const ls = buka ? '<div aria-labelledby="pi-pp-l' + ri + '" class="pi-pp-ls" id="pi-pp-ls' + ri + '" role="listbox">' + r.daftar.map(function (x, i) {
    return '<button aria-selected="' + (h.akhir === i) + '"' + (pilih(i) ? ' class="pi-pp-sdh"' : "") + ' data-pd="piPpPilih" data-v="' + ri + "|" + i + '" role="option" type="button"><i>' + (i + 1) + '</i><span>' + pdE_(x.nama) + '</span>' +
      (x.detik ? '<small>' + (Math.round(x.detik / 6) / 10).toLocaleString("id-ID") + ' mnt</small>' : "") + '</button>';
  }).join("") + '</div>' : "";
  const rk = h.n ? '<p class="pi-pp-rk"><b>' + h.n + '</b> dari ' + r.daftar.length + ' proses &#183; ' + (h.persen === null ? "waktu jahitnya belum semua diukur" : '<b>±' + h.persen + '%</b> waktu jahit') + (satu ? "" : ' &#183; ' + fpTaut_("Atur satu-satu", "piPpSatu", String(ri), "proses " + r.nama)) + '</p>' : "";
  const ck = satu ? '<div aria-labelledby="pi-pp-l' + ri + '" class="pi-pp-ck" role="group">' + r.daftar.map(function (x, i) {
    return '<button aria-checked="' + pilih(i) + '" data-pd="piPpCentang" data-v="' + ri + "|" + i + '" id="pi-pp-c' + ri + "-" + i + '" role="checkbox" type="button"><span class="pi-pp-kt">' + pdIkon_("centang", 14, 3) + '</span><i>' + (i + 1) + '</i><span>' + pdE_(x.nama) + '</span></button>';
  }).join("") + '</div>' : "";
  return '<div class="pi-pp-w"><span class="pd-lbl" id="pi-pp-l' + ri + '">Sudah sampai proses mana' + (banyak ? ' &#183; ' + pdE_(r.nama) : "") + '</span><div class="pi-pp-ank"><button aria-expanded="' + buka + '" aria-haspopup="listbox" aria-labelledby="pi-pp-l' + ri + ' pi-pp-' + ri + '" class="pi-pp' + (buka ? " pi-pp-on" : "") +
    '" data-pd="piPpBuka" data-v="' + ri + '" id="pi-pp-' + ri + '" type="button">' + label + pdIkon_("bawah", 18) + '</button>' + ls + '</div>' + rk + ck + '</div>';
}
/** Ketukan di pilihan proses: f(m, pilihan barang itu, nomor proses, barangnya) mengembalikan id kotak yang mendapat kursor. */
function piPpUbah_(f) {
  return blUbah_(function (m, v) {
    const a = String(v).split("|").map(Number), r = piResep_(m).R[a[0]]; if (!r) return "";
    const p = m.pp[r.k] = m.pp[r.k] || { s: [], satu: false, n: r.daftar.length }; return f(m, p, a[1], a[0]);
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
    piKd: blUbah_(function (m, v) { m.kd = v; m.ppBuka = ""; if (!v) return ""; piProsesMuat_(m); const X = piResep_(m); return X.R.length ? "pi-pp-0" : piBebas_(m, X) ? "pi-sudah" : "pi-kd-1"; }),
    piPpBuka: function (v) {
      blUbah_(function (m) { const r = piResep_(m).R[Number(v)]; if (!r) return ""; m.ppBuka = m.ppBuka === r.k ? "" : r.k; return "pi-pp-" + v; }, true)(v);
      const ls = document.querySelector("#pd-ml .pi-pp-ls"); if (ls) ls.scrollIntoView({ block: "nearest" });   // daftarnya melayang di bawah tombol: di HP sering di luar layar
    },
    piPpPilih: piPpUbah_(function (m, p, i, ri) { p.s = []; for (let k = 0; k <= i; k++) p.s.push(k); m.ppBuka = ""; return "pi-pp-" + ri; }),   // proses sebelumnya ikut selesai
    piPpSatu: piPpUbah_(function (m, p, i, ri) { p.satu = true; m.ppBuka = ""; return "pi-pp-c" + ri + "-0"; }),
    piPpCentang: piPpUbah_(function (m, p, i, ri) { const j = p.s.indexOf(i); if (j === -1) p.s.push(i); else p.s.splice(j, 1); return "pi-pp-c" + ri + "-" + i; }),
    piProsesUlang: function () { const m = blAktif_(); if (!m) return; m.ppGalat = ""; piProsesMuat_(m); fpGambar_("pi-kd-1"); },
    piSimpan: piSimpan_, piBatal: piBatal_,
    piDaftar: function (po) { pdMlBuka_({ j: "pindahan", po: po }); }
  });
  PD_IKON.pindah = ["M4 8h13", "M14 4l4 4l-4 4", "M20 16H7", "M10 12l-4 4l4 4"];   // dua panah berlawanan; Setor memakai "tambah"
  /** Escape menutup daftar proses dulu, baru kartunya (kartu = <dialog>: Escape bawaannya menutup kartu). */
  document.addEventListener("keydown", function (ev) {
    const m = PD_ML; if (ev.key !== "Escape" || !m || m.j !== "pindah" || !m.ppBuka) return;
    ev.preventDefault(); ev.stopPropagation(); m.ppBuka = ""; const b = document.querySelector("#pd-ml .pi-pp-on"); fpGambar_(b ? b.id : "");
  }, true);
  /** Ketukan di luar daftar proses menutupnya tanpa menggambar ulang kartu: ketukannya sendiri (tombol lain, kotak isian) tetap sampai. */
  document.addEventListener("click", function (ev) {
    const m = PD_ML; if (!m || m.j !== "pindah" || !m.ppBuka || (ev.target && ev.target.closest && ev.target.closest(".pi-pp-ank"))) return;
    m.ppBuka = ""; const ls = document.querySelector("#pd-ml .pi-pp-ls"), b = document.querySelector("#pd-ml .pi-pp-on");
    if (ls) ls.remove(); if (b) { b.classList.remove("pi-pp-on"); b.setAttribute("aria-expanded", "false"); }
  }, true);
})();
