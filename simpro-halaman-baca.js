/* ============================================================
 * HALAMAN BACA: RINCIAN, KIRIMAN, LAPORAN, DAFTAR SELISIH, RIWAYAT, RINGKASAN QC (21 Des 2026; tanpa perubahan gs)
 * ============================================================
 * Femri memilih opsi A "digabung ke tab Order" dari dua pratinjau. Tujuh menu yang isinya hanya dibaca dibagi menurut pertanyaannya:
 *   tentang SATU order   jadi tombol di dalam order itu (tab Order): Perjalanan (langkah yang sudah ada, simpro-produksi.js), Rincian (dulu Detail
 *                        Order), Kiriman (dulu Siap Kirim dan Terkirim), Laporan (dulu Laporan per PO).
 *   lintas order         tetap satu menu, isinya ditata ulang: Daftar Selisih, Riwayat, Ringkasan QC.
 * Hanya dimuat di /p/produksi.html, SESUDAH simpro-produksi.js dan SEBELUM simpro-spk.js. Kalau berkas ini gagal dimuat, ketujuh menu lama muncul lagi
 * dengan isinya yang lama. Kode lama itu cadangan, bukan kode mati.
 *
 * TIDAK ADA RUMUS PRODUKSI DI SINI: angka dan temuannya datang jadi dari rute yang dipakai halaman lamanya. Yang dihitung di layar hanya jumlah per kolom
 * dan beda antartahap. Yang janggal (minus, lebih) disebut, tidak dijepit ke nol.
 *
 * SAMBUNGAN, semuanya ber-typeof:
 *   simpro-spk.js        spSwitchTab -> hbAlih_ (keempat tab lama membuka tab Order) | spRenderSub_ -> hbPindah_ | spMuatRiwayat, spSwitchRiwayat -> hbRiw*
 *   simpro-produksi.js   pdSatuOrder_ -> hbPil_, hbBagian_ | pdMuatPO_ -> hbMuatSisi_ | pdBuka_ -> hbBuka_ | pdRenderTab_ -> hbTab_ | pdBasi_ -> hbBasi_
 *                        | pdSegarkan_ -> hbGambar_ | pdPutar_ -> hbJalan_ | pdIsiMenu_ -> hbPindah_
 *
 * Keadaan (HB_S): sisi = bagian order yang terbuka, ikut berpindah order; warna = saringan laporan per order; buka = yang sedang dibuka (surat jalan, lipatan,
 * catatan); riw, lps, qc = saringan ketiga halaman. Data (HB_D) dimuat hanya saat bagiannya dibuka: menghitung satu laporan bisa 15 detik.
 *
 * Kotak cari Riwayat dan tombol saringan ada di #hb-alat, DI LUAR panel: aturan luas [id^="sp-panel-"] input di simpro-spk.css mengalahkan kelas mana pun.
 * Membatalkan catatan tetap lewat spBatalkanCatatan (kartu alasan dan rute yang sama dengan Riwayat lama), haknya spBolehBatalRiwayat_.
 * PENJAGA: uji/jalan256.py. */

const HB_ADA = typeof PD_AKSI === "object" && typeof PD_KARTU === "object";
/** Tab lama -> bagian order yang menggantikannya. */
const HB_PINDAH = { detailorder: "rinci", stok: "kirim", terkirim: "kirim", lprpo: "lapor" };
const HB_SISI = [["jalan", "Perjalanan"], ["rinci", "Rincian"], ["kirim", "Kiriman"], ["lapor", "Laporan"]];
/** Rute tiap bagian order: [rute, isi permintaan, umur data yang masih dipakai, tulisan selama menunggu]. */
const HB_RUTE = {
  rinci: ["getSPKCetak", function (po) { return { id: po }; }, 10 * 60000, "Memuat rincian order..."],
  kirim: ["getStokSiapKirim", function (po) { return { idPurchaseOrder: po }; }, 3 * 60000, "Memuat kiriman..."],
  lapor: ["getLaporanProduksi", function (po) { return { payload: { idPurchaseOrder: po } }; }, 15 * 60000, "Menghitung laporan order ini, bisa sampai 15 detik..."]
};
const HB_UMUR_MS = 3 * 60000, HB_BATAS = 80, HB_BATAS_PO = 400;
const HB_S = { sisi: "jalan", warna: {}, buka: {}, riw: { jenis: "", cari: "", batas: HB_BATAS }, lps: { hari: 90, semua: false }, qc: { periode: "bulan_ini", po: "" } };
const HB_D = {};
let HB_CARI_JAM = 0;

/* ---------- pemuat ---------- */

function hbX_(k) { return HB_D[k] || (HB_D[k] = { d: null, jalan: false, galat: "", jam: 0, basi: false }); }
/** Satu pemuat untuk semua: data yang masih muda tidak diminta lagi, jawaban yang tersusul dibuang. */
function hbAmbil_(k, aksi, isi, umur, paksa) {
  const X = hbX_(k);
  if (!paksa && !X.basi && (X.jalan || (X.d && Date.now() - X.jam < umur))) return;
  const urut = spMuatMulai_("hb_" + k);
  X.jalan = true; X.basi = false; X.galat = "";
  pdBaca_(aksi, isi).then(function (d) {
    if (spMuatBasi_("hb_" + k, urut)) return false;
    X.d = d.data || d; X.jalan = false; X.jam = Date.now(); return true;
  }).catch(function (e) {
    if (spMuatBasi_("hb_" + k, urut)) return false;
    X.jalan = false; X.galat = spPesanGalat_(e, "Data ini"); return true;
  }).then(function (kini) { if (kini) { hbGambar_(); pdPutar_(); } });
  pdPutar_();
}
/** Ada yang disimpan di halaman ini: semuanya dibaca ulang saat dibuka lagi. */
function hbBasi_() { Object.keys(HB_D).forEach(function (k) { HB_D[k].basi = true; }); }
function hbKunciOrder_(po) { return HB_RUTE[HB_S.sisi] ? HB_S.sisi + "|" + po : ""; }
/** Bagian order yang sedang terbuka, dan hanya itu. Dipanggil pdMuatPO_ (memilih order, membuka tab, sesudah menyimpan, muat ulang). */
function hbMuatSisi_(po) {
  const r = HB_RUTE[HB_S.sisi];
  if (r && po && window.SP_TAB === "pdorder" && PD_S.order === po) hbAmbil_(hbKunciOrder_(po), r[0], r[1](po), r[2]);
}
function hbMuatHal_(t, paksa) {
  if (t === "lprselisih") hbAmbil_("lps", "getDaftarSelisihProduksi", { payload: { hari: HB_S.lps.hari, semua: HB_S.lps.semua } }, 10 * 60000, paksa);
  else if (t === "qcring") {
    hbAmbil_("qc", "getRingkasanQC", { payload: { periode: HB_S.qc.periode, tahap: "", cari: HB_S.qc.po } }, HB_UMUR_MS, paksa);
    if (HB_S.qc.po) hbAmbil_("qcpo|" + HB_S.qc.po, "getRiwayatInspeksiPO", { idPurchaseOrder: HB_S.qc.po }, HB_UMUR_MS, paksa);
  } else if (t === "riw") { hbRiwMuat_("", paksa); const po = hbRiwPO_(); if (po) hbRiwMuat_(po, paksa); }
}
/** Ada yang sedang dimuat untuk yang tampil sekarang? (ikon muat ulang) null = bukan urusan berkas ini. */
function hbJalan_() {
  const t = window.SP_TAB, awal = { lprselisih: "lps", qcring: "qc", riw: "riw|" }[t];
  if (t === "pdorder") { const k = hbKunciOrder_(PD_S.order); return !!(k && HB_D[k] && HB_D[k].jalan); }
  return awal ? Object.keys(HB_D).some(function (k) { return k.indexOf(awal) === 0 && HB_D[k].jalan; }) : null;
}

/* ---------- sambungan ---------- */

function hbPindah_(tab) { return HB_ADA && !!HB_PINDAH[tab]; }
function hbHal_(t) { return HB_ADA && !!HB_HAL[t]; }
/** Tab lama dipanggil dari mana pun (menu, kotak Cari, tautan, baris daftar order): order yang terpilih dibuka di tab Order, di bagian yang menggantikannya. */
function hbAlih_(tab) {
  if (!hbPindah_(tab)) return false;
  const po = pdT_(window.SP_PO_AKTIF); HB_S.sisi = HB_PINDAH[tab];
  if (po) PD_S.order = po;
  if (window.SP_TAB !== "pdorder") spSwitchTab("pdorder"); else if (PD_S.siap) { if (po) PD_AKSI.order(po); else { hbMuatSisi_(PD_S.order); pdGambarOrder_(); } }
  return true;
}
/** Nama tab lama untuk yang sedang terbuka: dibaca kotak Cari supaya tempat yang sudah terbuka tidak ditawarkan lagi. */
function hbTabKini_() { return window.SP_TAB !== "pdorder" ? window.SP_TAB : { rinci: "detailorder", kirim: "stok", lapor: "lprpo" }[HB_S.sisi] || "pdorder"; }
/** Ringkasan QC untuk satu order ("" = semua). Yang dicari seluruh pemeriksaannya, bukan bulan ini saja. */
function hbQcSatu_(po) {
  HB_S.qc.po = po; HB_S.buka.sesi = false; hbX_("qc").d = null;
  if (po && HB_S.qc.periode === "bulan_ini") HB_S.qc.periode = "semua";
}
/** Dipanggil spPilihPO sebelum tabnya dibuka: order DAN tabnya disebut sekaligus (kotak Cari, tombol menuju subtab). Halaman lintas order
 *  lalu terbuka untuk order itu. Order yang kebetulan masih terpilih dari pekerjaan sebelumnya tidak menyaring apa pun. */
function hbUntukPO_(po, tab) {
  if (!HB_ADA || !po) return;
  if (tab === "qcring" && HB_S.qc.po !== po) hbQcSatu_(po);
  else if (tab === "riw") HB_S.riw.cari = String(po);
}
/** Dipanggil pdRenderTab_ untuk SEMUA tab: kelas halaman, dan bilah saringannya. */
function hbTab_(t) { document.body.classList.toggle("hb-mode", hbHal_(t)); hbAlat_(); }
/** Dipanggil pdBuka_ untuk SEMUA subtab -> true kalau halaman ini milik berkas ini. */
function hbBuka_(t) {
  if (!hbHal_(t)) return false;
  if (PD_S.siap) hbMuatHal_(t);
  hbGambar_(); return true;
}
function hbPanel_(t) {
  const p = pdPanelEl_(SP_ALIAS_PANEL[t] || t); if (!p) return null;
  let el = p.querySelector(":scope > .hb-hal");
  if (!el) { el = document.createElement("div"); el.className = "pd-panel hb-hal"; p.insertBefore(el, p.firstChild); }
  return el;
}
/** Menggambar saja, untuk yang sedang tampil. */
function hbGambar_() {
  const t = window.SP_TAB;
  if (t === "pdorder") { pdGambarOrder_(); return; }
  if (!hbHal_(t)) return;
  hbAlat_(); pdTulis_(hbPanel_(t), PD_S.siap ? HB_HAL[t]() : spMuatHtml_("Memuat..."));
}

/* ---------- potongan tampilan ---------- */

function hbKartu_(h) { return h ? '<div class="pd-kartu">' + h + '</div>' : ""; }
function hbKj_(judul, ket) { return '<div class="pd-kj"><h2>' + judul + '</h2><span>' + (ket || "") + '</span></div>'; }
/** Judul dan keterangannya; kanan = angka. Semua isian sudah aman untuk HTML. */
function hbIsi_(judul, teks, kanan) {
  const t = teks ? '<span>' + teks + '</span>' : "";
  return kanan ? '<div class="hb-isi hb-brs"><div><b>' + judul + '</b>' + t + '</div><b class="pd-num">' + kanan + '</b></div>' : '<div class="hb-isi"><b>' + judul + '</b>' + t + '</div>';
}
function hbCttn_(teks, kls) { return '<div class="pd-cttn' + (kls ? " " + kls : "") + '"><span>' + teks + '</span></div>'; }
function hbCip_(aksi, a, kini, nama) {
  return '<div aria-label="' + nama + '" class="hb-chp" role="group">' + a.map(function (x) { return '<button aria-pressed="' + (x[0] === kini) + '" data-pd="' + aksi + '" data-v="' + pdE_(x[0]) + '" type="button">' + x[1] + '</button>'; }).join("") + '</div>';
}
function hbLipat_(k, judul, ket, isi) {
  const b = !!HB_S.buka[k];
  return '<button aria-expanded="' + b + '" class="pd-lp" data-pd="hbLipat" data-v="' + pdE_(k) + '" type="button"><b>' + judul + '</b><i>' + ket + '</i>' + pdIkon_("bawah") + '</button>' + (b ? isi : "");
}
/** Baris yang bisa dibuka (surat jalan, catatan) atau membawa ke tempat lain. */
function hbBaris_(o) {
  return '<button class="pd-r hb-r' + (o.buka ? " pd-buka" : "") + (o.batal ? " hb-btl" : "") + '"' + (o.lipat ? ' aria-expanded="' + !!o.buka + '"' : "") + ' data-pd="' + o.aksi + '" data-v="' + pdE_(o.v) + '" type="button"><span class="pd-nm">' + o.nama + '</span><span class="pd-pc1 pd-num">' + o.kanan +
    '</span>' + pdIkon_(o.lipat ? "bawah" : "kanan", 18) + '<span class="pd-kt">' + o.ket + '</span></button>';
}
function hbJml_(q) { return Object.keys(q || {}).reduce(function (t, s) { return t + (Number(q[s]) || 0); }, 0); }
function hbTanda_(n) { return n ? (n > 0 ? "+" : "&#8722;") + pdN_(Math.abs(n)) : "cocok"; }
/** Muat atau tidaknya kolom size di lebar kartunya: huruf 14 px, tujuh digit pun tetap satu baris. Yang tidak muat ditulis berjajar, bukan digeser. */
function hbMuatKolom_(kol, baris) {
  const lebar = (pdLebar_() ? Math.min(1240, window.innerWidth - 48) * 7 / 13 : window.innerWidth - 26) * .49;
  return kol.reduce(function (t, s) { return t + 10 + Math.max(String(s).length * 7.6, Math.max.apply(null, [1].concat(baris.map(function (b) { return String(pdN_(b.q[s])).length; }))) * 8.4); }, 0) <= lebar;
}
/** baris = [{ n: nama (HTML), q: { size: n }, t: jumlahnya, k: { size: kelas warna } }]. semua = baris jumlah di bawahnya. */
function hbTabel_(kepala, kol, baris, semua) {
  if (semua && baris.length > 1) {
    const q = {}; kol.forEach(function (s) { q[s] = baris.reduce(function (t, b) { return t + (Number(b.q[s]) || 0); }, 0); });
    baris = baris.concat({ n: "Semua", q: q, t: baris.reduce(function (t, b) { return t + b.t; }, 0), kaki: true });
  }
  const warna = function (b, s, n) { return (b.k && b.k[s]) || (n < 0 ? "pd-mrh" : n ? "" : "hb-0"); };
  if (!hbMuatKolom_(kol, baris)) return '<div class="hb-jjr">' + baris.map(function (b) {
    const ada = kol.filter(function (s) { return Number(b.q[s]) || (b.k && b.k[s]); });
    return hbIsi_(b.n, ada.length ? '<span class="hb-uk">' + ada.map(function (s) { return '<span class="' + warna(b, s, Number(b.q[s]) || 0) + '">' + pdE_(s) + ' <b class="pd-num">' + pdN_(b.q[s]) + '</b></span>'; }).join("") + '</span>' : "", pdN_(b.t));
  }).join("") + '</div>';
  const sel = function (b, s) { const n = Number(s === null ? b.t : b.q[s]) || 0, w = warna(b, s, n); return '<td' + (w ? ' class="' + w + '"' : "") + '>' + pdN_(n) + '</td>'; };
  const tr = function (b) { return '<tr><td>' + b.n + '</td>' + kol.map(function (s) { return sel(b, s); }).join("") + sel(b, null) + '</tr>'; };
  const kaki = baris.filter(function (b) { return b.kaki; });
  return '<table class="hb-t"><thead><tr><th>' + kepala + '</th>' + kol.map(function (s) { return '<th>' + pdE_(s) + '</th>'; }).join("") + '<th>Total</th></tr></thead><tbody>' + baris.filter(function (b) { return !b.kaki; }).map(tr).join("") + '</tbody>' + (kaki.length ? '<tfoot>' + kaki.map(tr).join("") + '</tfoot>' : "") + '</table>';
}
/** Datanya belum ada: sedang dimuat, atau gagal dan boleh dicoba lagi. "" = datanya ada. */
function hbTunggu_(k, judul, teks) {
  const X = hbX_(k); if (X.d) return "";
  return hbKartu_((judul ? hbKj_(judul, "") : "") + (X.galat ? pdUlangHtml_(X.galat, "hbUlang", "") : spMuatHtml_(teks)));
}
/** Datanya ada tapi sedang diperbarui, atau gagal diperbarui: disebut, supaya angka lama tidak terbaca sebagai angka sekarang. */
function hbKabar_(k) { const X = hbX_(k); return X.galat ? hbKartu_(pdUlangHtml_("Belum bisa diperbarui, yang tampil angka sebelumnya. " + X.galat, "hbUlang", "")) : X.jalan ? hbKartu_(hbCttn_("Memuat angka terbaru...", "hb-baru")) : ""; }
/** Nama barisnya: warnanya saja kalau ordernya satu barang, kalau tidak "Atasan Krem". */
function hbNamaBaris_(a, b) {
  const satu = pdUnik_(a.map(function (x) { return [x.artikel, x.style].map(pdT_).join("|"); })).length < 2, n = pdNama_(b.artikel, b.style);
  return pdE_(satu ? pdT_(b.warna) || n.nama : [n.gaya || n.nama, pdT_(b.warna)].filter(Boolean).join(" "));
}
function hbNamaPO_(po, cadangan) { const p = pdPO_(po); return p && [].concat(p.artikel || []).length ? pdNamaPO_(p, po).nama : pdT_(cadangan) || po; }
/** Tautan dari catatan orang hanya dibuka kalau memang alamat web. */
function hbUrl_(u) { return /^https?:\/\//i.test(pdT_(u)) ? pdE_(u) : ""; }
function hbCetak_(kls, teks, alamat, judul, sub) { return spTombolDok_("pd-btn" + (kls ? " " + kls : ""), teks, "/p/cetak.html?jenis=" + alamat, judul, sub); }

/* ============================================================
 * SATU ORDER
 * ============================================================ */

function hbPil_() {
  return '<div aria-label="Bagian order" class="hb-pil" role="group">' + HB_SISI.map(function (x) { return '<button aria-pressed="' + (HB_S.sisi === x[0]) + '" data-pd="hbSisi" data-v="' + x[0] + '" type="button">' + x[1] + '</button>'; }).join("") + '</div>';
}
/** Isi bagian yang terbuka; "" = Perjalanan, digambar pdSatuOrder_ sendiri. */
function hbBagian_(po) {
  const r = HB_RUTE[HB_S.sisi]; if (!r) return "";
  const k = hbKunciOrder_(po);
  return hbTunggu_(k, "", r[3]) || hbKabar_(k) + { rinci: hbRinci_, kirim: hbKiriman_, lapor: hbLapor_ }[HB_S.sisi](po, hbX_(k).d);
}

/* ---------- Rincian ---------- */

function hbWarnaItem_(it) {
  const kol = (it.sizeColumns || []).map(pdT_);
  const baris = (it.warnaList || []).map(function (w) {
    const q = Object.assign({}, w.sizeQty);
    (w.detailAllSizeParsed || []).forEach(function (x) { const s = pdT_(x.label || x.size); if (s && q[s] === undefined) q[s] = Number(x.qty) || 0; });   // size anak: nilainya hanya ada di sini
    Object.keys(q).forEach(function (s) { if (Number(q[s]) && kol.indexOf(s) === -1) kol.push(s); });
    return { n: pdE_(w.warna || "-"), q: q, t: Number(w.totalQtyWarna) || 0 };
  });
  return { kol: kol, baris: baris };
}
function hbKain_(it) {
  const a = (it.kainArtikel && it.kainArtikel.length ? it.kainArtikel : it.komposisiKain || []).map(function (k) { return k && typeof k === "object" ? pdT_(k.nama || k.jenis) : pdT_(k); }).filter(Boolean);
  return hbIsi_("Kain", a.length ? pdE_(a.join(", ")) : "belum tercatat");
}
function hbFoto_(a) { const h = a.map(function (x) { return spThumbLampiran_(x[0], x[1]); }).join(""); return h ? '<div class="hb-foto">' + h + '</div>' : ""; }
function hbRinci_(po, d) {
  const it = d.itemGroups || [], satu = it.length < 2, total = Number(d.totalQtyKeseluruhan !== undefined && d.totalQtyKeseluruhan !== null ? d.totalQtyKeseluruhan : d.totalQty) || 0;
  const milik = function (g) { return hbKain_(g) + (pdT_(g.catatanOrder) ? hbIsi_("Catatan jahit", pdE_(g.catatanOrder)) : ""); };
  const barang = it.length ? it.map(function (g) {
    const w = hbWarnaItem_(g);
    return hbKartu_(hbKj_(satu ? "Warna dan size" : pdE_([pdT_(g.artikel), pdT_(g.style)].filter(Boolean).join(" / ") || "Tanpa nama"), pdN_(satu ? total : g.totalQtyItem) + " pcs") + hbTabel_("Warna", w.kol, w.baris, true) +
      (satu ? "" : milik(g)) + hbFoto_([[g.gambarOrder, "Foto model"], [g.scOrder, "Size chart"]]));
  }).join("") : hbKartu_(hbKj_("Warna dan size", "") + hbCttn_("Belum ada rincian barangnya."));
  const st = d.standarKlien || {}, stTeks = pdT_(typeof st === "string" ? st : st.catatan), stUrl = hbUrl_(st.url), klien = Array.isArray(d.kainDariKlien) ? d.kainDariKlien : [], jadwal = d.jadwalKirim || [], lampiran = Array.isArray(d.urlFileLainnya) ? d.urlFileLainnya : [];
  return (d.isDraft ? hbKartu_(hbCttn_('<span class="pd-kun">Order ini belum disetujui.</span> Isinya masih bisa berubah, jangan dijadikan dasar memotong kain.')) : "") + barang + hbKartu_((satu && it.length ? milik(it[0]) : "") +
    klien.map(function (k) {
      k = k || {}; const n = Number(k.jumlah) || 0;
      return hbIsi_("Kain dari klien", pdE_([pdT_(k.nama), pdT_(k.warna)].filter(Boolean).join(", ") || "-") + '<br>' + (pdT_(k.tanggal) ? "diterima " + (pdTgl_(k.tanggal) || pdE_(k.tanggal)) : '<span class="pd-kun">belum diterima</span>') + (pdT_(k.keterangan) ? ", " + pdE_(k.keterangan) : ""), n ? pdN_(n) + " " + pdE_(k.satuan || "yds") : "");
    }).join("") + (klien.length ? hbCttn_("Kekurangan kain klien bukan tanggungan RJD. Catat pemakaiannya apa adanya, supaya ada dasarnya kalau ditanyakan.") : "") +
    (stTeks || stUrl ? hbIsi_("Standar klien", pdE_(stTeks) + (stUrl ? '<a class="pd-taut" href="' + stUrl + '" rel="noopener" target="_blank">Buka dokumennya' + pdIkon_("kanan", 16) + '</a>' : "")) : "") +
    (pdT_(d.catatanKlien) ? hbIsi_("Pesan klien", pdE_(d.catatanKlien)) : "") + (pdT_(d.catatanAdmin) ? hbIsi_("Catatan admin", pdE_(d.catatanAdmin)) : "") +
    (jadwal.length > 1 ? jadwal.map(function (j) { return hbIsi_("Kirim " + pdE_(j.tanggal || j.tanggalKirim || "tanpa tanggal"), pdE_(j.keterangan || j.catatan), pdN_(j.qty || j.jumlah) + " pcs"); }).join("") : "") +   // satu tahap = sama dengan deadline di atas
    (pdT_(d.tanggalDiajukan) || pdT_(d.noSOHasil) ? hbIsi_("Order masuk", [pdE_(d.tanggalDiajukan), pdE_(d.noSOHasil)].filter(Boolean).join(", ")) : "") +
    hbFoto_(lampiran.map(function (u, i) { return [u, "Berkas " + (i + 1)]; })) +
    '<div class="hb-kaki">' + hbCetak_("pd-ut", "Cetak SPK", "spk&id=" + encodeURIComponent(po), "SPK produksi", "PO penuh, semua line") + '</div>');
}

/* ---------- Kiriman ---------- */

function hbKiriman_(po, d) {
  const a = d.baris || [], kol = (d.sizeKolom || []).map(pdT_), nama = function (b) { return hbNamaBaris_(a, b); }, num = function (x) { return Number(x) || 0; };
  const ada = a.filter(function (b) { return num(b.totalSiap) || Object.keys(b.siap || {}).some(function (s) { return num(b.siap[s]); }); }), habis = a.filter(function (b) { return ada.indexOf(b) === -1 && num(b.totalTerkirim) > 0; });
  const minus = ada.some(function (b) { return Object.keys(b.siap || {}).some(function (s) { return num(b.siap[s]) < 0; }); }), gagal = a.reduce(function (t, b) { return t + Math.max(0, num(b.totalLolos) - num(b.totalTerkirim) - num(b.totalSiap)); }, 0);
  const siap = !a.length ? hbKartu_(hbKj_("Siap kirim", "") + hbCttn_("Belum ada yang lolos QC Finishing. Barang siap kirim dihitung dari sana.")) : hbKartu_(hbKj_("Siap kirim", pdN_(d.totalSiap) + " pcs") +
    (ada.length ? hbTabel_("Warna", kol, ada.map(function (b) { return { n: nama(b), q: b.siap || {}, t: num(b.totalSiap) }; }), true) : hbCttn_("Yang lolos QC sudah terkirim semua.")) +
    (ada.length && habis.length ? hbCttn_((habis.length < 4 ? habis.map(nama).join(", ") : habis.length + " warna lain") + " sudah terkirim semua.") : "") +
    (minus ? hbCttn_('<span class="pd-mrh">Angka minus</span> berarti barangnya sudah dikirim, tapi lolos QC-nya belum dicatat.') : "") +
    (gagal ? hbCttn_(pdN_(gagal) + " pcs lolos QC tapi ternyata tidak jadi (BTJ), jadi tidak dihitung siap kirim.") : "") +
    (num(d.totalSiap) > 0 && !window.SP_LIHAT_SAJA ? '<div class="hb-kaki"><a class="pd-btn pd-ut" href="/p/pengiriman.html?po=' + encodeURIComponent(po) + '" rel="noopener" target="_blank">Buat surat jalan</a></div>' : ""));
  const sj = (d.pengiriman || []).slice().sort(function (x, y) { return pdT_(y.tanggal).localeCompare(pdT_(x.tanggal)); });
  if (!sj.length) return siap + hbKartu_(hbKj_("Sudah dikirim", "") + hbCttn_("Belum ada surat jalan untuk order ini."));
  const kirim = a.filter(function (b) { return num(b.totalTerkirim); });
  return siap + hbKartu_(hbKj_("Sudah dikirim", pdN_(d.totalTerkirim) + " dari " + pdN_(d.totalLolos) + " pcs lolos QC") + sj.map(function (p) {
    const k = "sj|" + p.idPengiriman, b = !!HB_S.buka[k], w = {}, urut = [], ks = [];
    (p.baris || []).forEach(function (x) { const n = nama(x), s = pdT_(x.size); if (!w[n]) { w[n] = {}; urut.push(n); } w[n][s] = (w[n][s] || 0) + num(x.jumlah); if (ks.indexOf(s) === -1) ks.push(s); });
    return hbBaris_({ aksi: "hbLipat", v: k, lipat: true, buka: b, nama: pdTgl_(p.tanggal) || "Tanpa tanggal", kanan: pdN_(p.total) + " pcs", ket: [p.idPengiriman, p.metode, p.jenis, pdT_(p.noResi) ? "resi " + pdT_(p.noResi) : ""].filter(Boolean).map(pdE_).join(", ") }) +
      (b ? '<div class="hb-det">' + hbTabel_("Warna", fpUkuranUrut_(ks), urut.map(function (n) { return { n: n, q: w[n], t: hbJml_(w[n]) }; }), true) + '<div class="hb-tmb">' + hbCetak_("", "Cetak surat jalan", "suratjalan&id=" + encodeURIComponent(p.idPengiriman), "Surat jalan", p.idPengiriman) + '</div></div>' : "");
  }).join("") + (sj.length > 1 ? hbLipat_("kirimsemua", "Semua surat jalan dijumlah", "yang sudah terkirim per warna dan size", hbTabel_("Warna", kol, kirim.map(function (b) { return { n: nama(b), q: b.terkirim || {}, t: num(b.totalTerkirim) }; }), true)) : ""));
}

/* ---------- Laporan ---------- */

/** jenis temuan server -> [kalimatnya ({n} = jumlahnya), yang perlu dilakukan, tautan: [tulisan, tab atau bagian order]]. Yang tidak ada di sini memakai judul dari server. */
const HB_TEMUAN = {
  dibagiLebih: ["Dibagi ke line{n} lebih banyak daripada dipotong", "Salah satu catatannya keliru: hasil potong atau pembagiannya.", ["Lihat pembagiannya", "bagi"]],
  setorLebih: ["Disetor line{n} lebih banyak daripada dibagikan", "Periksa setorannya, atau pembagian yang belum dicatat.", ["Lihat setorannya", "tercatat"]],
  lolosLebih: ["Lolos QC{n} lebih banyak daripada disetor", "Periksa catatan QC Finishing, atau setoran yang belum dicatat.", ["Buka QC Finishing", "qc"]],
  kirimLebih: ["Terkirim{n} lebih banyak daripada lolos QC", "Catat QC Finishing yang terlewat, atau periksa surat jalannya.", ["Lihat kirimannya", "kirim"]],
  tagihLebih: ["Ditagih{n} lebih banyak daripada terkirim", "Periksa invoicenya."],
  diTangan: ["Belum disetor line", "Tanyakan line pemegangnya: setor, kembalikan, atau batalkan pembagiannya kalau barangnya memang tidak ada.", ["Lihat setorannya", "tercatat"]],
  belumQC: ["Belum diperiksa QC", "Catat QC Finishing untuk setoran ini.", ["Buka QC Finishing", "qc"]],
  belumKirim: ["Lolos QC, belum dikirim", "Hitung barangnya di packing. Kalau ada, kirim susulan atau simpan. Kalau tidak ada, surat jalannya yang kurang.", ["Lihat kirimannya", "kirim"]],
  potongTakTercatat: ["Dibagi{n} lebih banyak daripada potong yang tercatat", "Masih dalam jumlah order, jadi kemungkinan hasil potongnya belum dicatat lengkap.", ["Buka Hasil Potong", "cutting"]],
  catatanPotongBeda: ["Hasil potong berbeda{n} dengan gelarannya", "Samakan keduanya: betulkan catatan yang salah.", ["Buka Hasil Potong", "cutting"]],
  packingLebih: ["Dipacking{n} lebih banyak daripada lolos QC", "Catat QC Finishing yang terlewat, atau batalkan plastik yang berlebih selagi packingnya belum ditutup.", ["Buka Packing", "kemas"]],
  belumTerbitPacking: ["Sudah dipacking, belum ada surat jalannya", "Terbitkan surat jalannya di Packing, atau buka kembali kalau isinya salah.", ["Buka Packing", "kemas"]],
  belumTerima: ["Terkirim, belum dicatat diterima klien", "", ["Buka Packing", "kemas"]],
  belumTerimaLama: ["Terkirim lebih dari 7 hari, belum dicatat diterima klien", "Minta tanda terima yang ditandatangani, lalu catat penerimaannya di Packing.", ["Buka Packing", "kemas"]],
  btjBelumKirim: ["Barang tidak jadi, belum ikut surat jalan", "Ikutkan di surat jalan berikutnya.", ["Buka BTJ", "btj"]],
  karungBukanBaik: ["Karung yang terbuka, rusak, atau hilang", "Tindak lanjuti dengan klien atau ekspedisi. Isi karung yang hilang tidak dihitung diterima.", ["Buka Packing", "kemas"]],
  periksaPacking: ["Catatan packing yang tidak cocok", "Buka Packing order ini, lalu betulkan catatannya.", ["Buka Packing", "kemas"]],
  sisaPotongan: ["Potongan yang belum dibagi ke line"], cacatPotong: ["Cacat potong, sudah dikurangkan"], belumTagih: ["Terkirim, belum ditagih"],
  potongLebih: ["Dipotong{n} lebih banyak daripada order"], potongKurang: ["Dipotong{n} kurang dari order"], kirimLebihOrder: ["Terkirim{n} lebih banyak daripada order"], kirimKurangOrder: ["Terkirim{n} kurang dari order"]
};
function hbBanyak_(t) { return pdN_(Math.abs(Number(t.total) || 0)) + " " + pdE_(t.satuan || "pcs"); }
function hbKalimat_(t) { return HB_TEMUAN[t.jenis] ? HB_TEMUAN[t.jenis][0].replace("{n}", "") : pdE_(t.judul); }
/** Kalimat dengan jumlahnya: "Dibagi ke line 2 pcs lebih banyak daripada dipotong", "2 pcs belum disetor line". */
function hbKalimatN_(t) {
  const k = HB_TEMUAN[t.jenis] ? HB_TEMUAN[t.jenis][0] : "";
  return !k ? pdE_(t.judul) + ", " + hbBanyak_(t) : k.indexOf("{n}") !== -1 ? k.replace("{n}", " " + hbBanyak_(t)) : hbBanyak_(t) + " " + k.charAt(0).toLowerCase() + k.slice(1);
}
/** "Sage size M", atau "Sage M 2, L 3; Hitam S 4". ringkas = nama warnanya saja. */
function hbDi_(d, t, ringkas) {
  const a = t.sel || [], w = pdUnik_(a.map(function (c) { return pdT_(c.baris); })), nama = {};
  (d.line || []).forEach(function (l) { nama[pdT_(l.idLine)] = pdT_(l.namaLine); });
  const line = pdUnik_([].concat.apply([], a.map(function (c) { return (c.line || []).map(function (x) { return nama[pdT_(x)] || pdLine_(x); }); })));
  const isi = a.length === 1 ? pdE_(w[0]) + (pdT_(a[0].size) ? " size " + pdE_(a[0].size) : "") : ringkas ? w.slice(0, 6).map(pdE_).join(", ") + (w.length > 6 ? ", dan " + (w.length - 6) + " lainnya" : "") : w.slice(0, 6).map(function (x) {
    return pdE_(x) + " " + a.filter(function (c) { return pdT_(c.baris) === x; }).map(function (c) { return pdE_(c.size) + " " + (t.jenis === "catatanPotongBeda" ? hbTanda_(Number(c.n) || 0) : pdN_(c.n)); }).join(", ");
  }).join("; ") + (w.length > 6 ? "; dan " + (w.length - 6) + " warna lain" : "");
  return [line.map(pdE_).join(", "), isi, pdE_(t.catatan)].filter(Boolean).join(", ");
}
function hbTautTemuan_(po, t) {
  const x = (HB_TEMUAN[t.jenis] || [])[2]; if (!x) return "";
  const a = x[1] === "tercatat" ? ["tercatat", po] : x[1] === "kirim" ? ["hbSisi", "kirim"] : ["ke", x[1] + "|" + po];
  if (a[0] === "ke" && window.SP_LIHAT_SAJA) return "";   // menuju form
  return '<button class="pd-taut" data-pd="' + a[0] + '" data-v="' + pdE_(a[1]) + '" type="button">' + x[0] + pdIkon_("kanan", 16) + '</button>';
}
/** Tahap yang tampil: [kunci di jawaban server, namanya, ikut dibandingkan]. Yang tidak dipakai order ini tidak disebut. */
function hbTahap_(d) {
  const ada = d.tahapAda || {}, T = d.total || {}, dua = ada.potong && ada.hasilPotong && Number(T.potong) !== Number(T.hasilPotong);
  return [["order", "Order", 1], [ada.potong ? "potong" : "hasilPotong", "Dipotong", 1]].concat(dua ? [["hasilPotong", "Hasil potong dicatat", 0]] : [], Number(T.keluar) ? [["keluar", "Diambil klien", 0]] : [], [["dibagi", "Dibagi ke line", 1], ["setor", "Disetor line", 1], ["lolos", "Lolos QC", 1]],
    ada.packing ? [["packing", "Dipacking", 0]] : [], [["kirim", "Terkirim", 1]], ada.terima ? [["terima", "Diterima klien", 0]] : [], ada.tagih ? [["tagih", "Ditagih", 0]] : []);
}
function hbRantai_(po, d) {
  const berat = { merah: 0, kuning: 1 }, kls = { merah: "pd-mrh", kuning: "pd-kun" }, per = {}, sel = {}, st = d.set && d.set.semuaDalamSet ? d.set : null, T = d.total || {}, kol = (d.sizeKolom || []).map(pdT_);
  (d.temuan || []).forEach(function (t) {
    const h = RJD_LP_TAHAP_TEMUAN[t.jenis]; if (!h || berat[t.tingkat] === undefined) return;
    if (!per[h] || berat[t.tingkat] < berat[per[h]]) per[h] = t.tingkat;
    (t.sel || []).forEach(function (c) { const k = [h, c.baris, c.size].join("|"); if (!sel[k] || berat[t.tingkat] < berat[sel[k]]) sel[k] = t.tingkat; });
  });
  const warnaSet = [].concat.apply([], ((st && st.daftar) || []).map(function (S) { return (S.warna || []).map(function (W) { return { k: "s:" + W.label, n: W.label, nilai: W.nilai || {}, baris: W.baris || [], kurang: W.anggotaKurang || [] }; }); }));
  const a = warnaSet.concat((d.baris || []).map(function (b) { return { k: "b:" + b.label, n: b.label, nilai: b.nilai || {}, baris: [b.label] }; }));
  const w = a.filter(function (x) { return x.k === HB_S.warna[po]; })[0], tahap = hbTahap_(d);
  const cip = a.length > 1 || kol.length > 1 ? hbCip_("hbWarna", [["", "Semua"]].concat(a.map(function (x) { return [x.k, pdE_(x.n)]; })), w ? w.k : "", "Warna yang ditampilkan") : "";
  if (w) return cip + hbTabel_("Tahap", kol, tahap.filter(function (t) { return !/^s:/.test(w.k) || (st.tahap || []).indexOf(t[0]) !== -1; }).map(function (t) {
    const q = w.nilai[t[0]] || {}, k = {}; kol.forEach(function (s) { w.baris.forEach(function (b) { const g = sel[[t[0], b, s].join("|")]; if (g && k[s] !== "pd-mrh") k[s] = kls[g]; }); });
    return { n: t[1], q: q, t: hbJml_(q), k: k };
  })) + (/^s:/.test(w.k) ? hbCttn_("Angkanya dalam set." + (w.kurang.length ? " Warna ini tidak dimiliki " + w.kurang.map(pdE_).join(", ") + ", jadi dihitung 0 set." : "")) : "");
  let dulu = null;
  const baris = tahap.map(function (t) {
    const n = Number(T[t[0]]) || 0, b = t[2] && dulu !== null ? n - dulu : null; if (t[2]) dulu = n;
    const s = st && st.total && st.total[t[0]] !== undefined && st.total[t[0]] !== null ? pdN_(st.total[t[0]]) : "";
    return '<tr><td>' + t[1] + '</td>' + (st ? '<td>' + s + '</td>' : "") + '<td>' + pdN_(n) + '</td><td class="' + (kls[per[t[0]]] || "hb-0") + '">' + (b === null ? (per[t[0]] ? "periksa" : "") : hbTanda_(b)) + '</td></tr>';
  }).join("");
  const lepas = st ? Object.keys(st.lepas || {}).filter(function (t) { return Number(st.lepas[t]) > 0; }).map(function (t) { const x = tahap.filter(function (y) { return y[0] === t; })[0]; return x ? x[1].toLowerCase() + " " + pdN_(st.lepas[t]) + " pcs" : ""; }).filter(Boolean) : [];
  return cip + '<table class="hb-t hb-3' + (st ? " hb-4" : "") + '"><thead><tr><th>Tahap</th>' + (st ? "<th>Set</th>" : "") + '<th>' + (st ? "Pcs" : "Jumlah") + '</th><th>Beda</th></tr></thead><tbody>' + baris + '</tbody></table>' +
    (st ? hbCttn_((st.daftar || []).map(function (S) { return "1 set " + pdE_(S.nama) + " = " + (S.anggota || []).map(pdE_).join(" + "); }).join("; ") + "." + (lepas.length ? " Belum ada pasangannya: " + lepas.join(", ") + "." : "")) : d.setGalat ? hbCttn_(pdE_(d.setGalat) + ". Laporan ini dihitung per potong.") : "");
}
function hbRentang_(r) { return !r || !r.mulai ? "" : r.mulai === r.selesai || !r.selesai ? pdTgl_(r.mulai) : pdTgl_(r.mulai) + " sampai " + pdTgl_(r.selesai); }
function hbPada_(teks) { const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})/.exec(pdT_(teks)); return m ? "Dihitung " + (pdUmur_(m[1]) === 0 ? "" : pdTgl_(m[1]) + " ") + m[2] + "." + m[3] : ""; }
function hbLapor_(po, d) {
  const T = d.temuan || [], num = function (x) { return Number(x) || 0; }, pokok = T.filter(function (t) { return t.tingkat === "merah"; }).concat(T.filter(function (t) { return t.tingkat === "kuning"; })), jalan = T.filter(function (t) { return t.tingkat === "proses"; }), info = T.filter(function (t) { return t.tingkat === "info"; });
  const k1 = hbKartu_(hbKj_("Yang tidak cocok", pokok.length ? pokok.length + " temuan" : "") + (pokok.length ? pokok.map(function (t) {
    const s = (HB_TEMUAN[t.jenis] || [])[1], di = hbDi_(d, t);
    return '<div class="hb-tm" data-jenis="' + pdE_(t.jenis) + '"><b class="' + (t.tingkat === "merah" ? "pd-mrh" : "pd-kun") + '">' + hbKalimatN_(t) + '</b><p>' + [di ? di + "." : "", s].filter(Boolean).join(" ") + '</p>' + hbTautTemuan_(po, t) + '</div>';
  }).join("") : hbCttn_(!(d.baris || []).length ? "Belum ada catatan produksi untuk order ini." : d.tuntas ? "Tidak ada. Order ini sudah terkirim penuh dan jumlahnya cocok." : "Tidak ada. Sejauh ini jumlahnya cocok.")) +
    (jalan.length ? '<div class="pd-g"><b>Masih berjalan</b><span>wajar, belum selesai</span></div>' + jalan.map(function (t) { return hbIsi_(t.jenis === "diTangan" ? "Masih dijahit" : hbKalimat_(t), hbDi_(d, t, true), hbBanyak_(t)); }).join("") : ""));

  const line = d.line || [], sisa = line.filter(function (l) { return num(l.diTangan) > 0; }), qc = d.qc || {}, tq = ["Potong", "Jahit", "Finishing"].filter(function (t) { return qc[t]; }).concat(Object.keys(qc).filter(function (t) { return ["Potong", "Jahit", "Finishing"].indexOf(t) === -1; })), f = qc.Finishing;
  const ketQ = function (q) { return [num(q.diperbaiki) ? pdN_(q.diperbaiki) + " dibetulkan" : "", num(q.afkir) ? pdN_(q.afkir) + " afkir" : "tidak ada afkir", num(q.ditahan) ? pdN_(q.ditahan) + " ditahan" : ""].filter(Boolean).join(", "); };
  const w = d.waktu || {}, tgl = [["Pesanan", pdTgl_(d.tanggalPesanan)], ["Potong", hbRentang_(w.potong)], ["Bagi ke line", hbRentang_(w.dibagi)], ["Setoran", hbRentang_(w.setor)], ["QC Finishing", hbRentang_(w.qc)], ["Kirim", hbRentang_(w.kirim)], ["Diterima klien", hbRentang_(w.terima)], ["Deadline", pdTgl_(d.deadline)]].filter(function (x) { return x[1]; });
  const inv = d.invoice || [], pak = d.packing || [], dr = d.dailyReport || [], set = d.set && d.set.semuaDalamSet ? d.set.invoice || {} : {};
  const lipat = (line.length ? hbLipat_("line", "Per line", line.length + " line, " + (!sisa.length ? "semua sudah disetor" : "sisa " + pdN_(sisa.reduce(function (t, l) { return t + num(l.diTangan); }, 0)) + " pcs di " + (sisa.length === 1 ? pdE_(sisa[0].namaLine || pdLine_(sisa[0].idLine)) : sisa.length + " line")),
      line.map(function (l) { return hbIsi_(pdE_(l.namaLine || pdLine_(l.idLine)), "dibagi " + pdN_(l.dibagi) + ", disetor " + pdN_(l.setor) + (num(l.kembali) ? ", dikembalikan " + pdN_(l.kembali) : "") + (num(l.diTangan) ? ', <span class="' + (num(l.diTangan) < 0 ? "pd-mrh" : "") + '">sisa ' + pdN_(l.diTangan) + '</span>' : ""), pdN_(l.lolosQC) + " lolos"); }).join("")) : "") +
    (tq.length ? hbLipat_("qc", "Pemeriksaan QC", f ? pdN_(f.diperiksa) + " diperiksa di finishing, " + ketQ(f) : "belum ada QC Finishing", tq.map(function (t) { return hbIsi_("QC " + pdE_(t), pdN_(qc[t].sesi) + " kali periksa, " + pdN_(qc[t].lolos) + " lolos, " + ketQ(qc[t]), pdN_(qc[t].diperiksa) + " pcs"); }).join("")) : "") +
    (tgl.length ? hbLipat_("waktu", "Tanggal tiap tahap", [w.potong ? "potong " + pdTgl_(w.potong.mulai) : "", w.kirim ? "kirim terakhir " + pdTgl_(w.kirim.selesai || w.kirim.mulai) : "belum ada kiriman"].filter(Boolean).join(", "), tgl.map(function (x) { return hbIsi_(x[0], x[1]); }).join("")) : "") +
    (pak.length ? hbLipat_("packing", "Packing dan penerimaan", pak.length + " packing", pak.map(function (x) { return hbIsi_("Packing ke-" + pdN_(x.kirimanKe), [pdE_(x.idPengiriman), x.status === "Diterima" ? "diterima " + pdTgl_(x.tanggalDiterima) + (pdT_(x.diterimaOleh) ? " oleh " + pdE_(x.diterimaOleh) : "") : x.status === "Terbit" ? "belum dicatat diterima" : pdE_(x.status), pdN_(x.karung) + " karung"].filter(Boolean).join(", "), pdN_(x.pcs) + " pcs"); }).join("")) : "") +
    (inv.length ? hbLipat_("inv", "Invoice", inv.length + " invoice, " + pdN_(inv.reduce(function (t, v) { return t + num(v.total); }, 0)) + " pcs ditagih", inv.map(function (v) { const s = set[v.idInvoice]; return hbIsi_(pdE_(v.idInvoice), s ? pdN_(s.set) + " set" : "", pdN_(v.total) + " pcs"); }).join("")) : "") +
    (dr.length ? hbLipat_("harian", "Laporan harian operator", "catatan operator, bukan hitungan barang", dr.map(function (x) { return hbIsi_(pdE_(x.divisi), "proses terakhir: " + pdE_(x.proses) + (hbRentang_(x) ? ", " + hbRentang_(x) : ""), pdN_(x.total) + " pcs"); }).join("")) : "") +
    (info.length ? hbLipat_("info", "Keterangan lain", info.length + " hal, bukan selisih barang", info.map(function (t) { return hbIsi_(hbKalimat_(t), hbDi_(d, t), hbBanyak_(t)); }).join("")) : "");
  return k1 + ((d.baris || []).length ? hbKartu_(hbKj_("Dari order sampai terkirim", "") + hbRantai_(po, d)) : "") + hbKartu_(lipat + '<div class="hb-kaki"><small>' + hbPada_(d.dihitungPada) + '</small>' + pdTombol_("Hitung ulang", "hbUlang", "") +
    hbCetak_("pd-ut", "Cetak laporan", "laporanproduksi&id=" + encodeURIComponent(po), "Laporan Produksi " + po, "dari potong sampai kirim, dan yang tidak cocok") + '</div>');
}

/* ============================================================
 * DAFTAR SELISIH
 * ============================================================ */

const HB_HARI = [30, 90, 180, 365];
function hbSelisih_() {
  const tg = hbTunggu_("lps", "", "Menghitung semua order, bisa sampai setengah menit..."); if (tg) return tg;
  const d = hbX_("lps").d, H = d.hitung || {}, g = { merah: [], kuning: [], terima: [], cocok: [] };
  (d.daftar || []).forEach(function (x) {
    const a = x.temuan || [], u = a.filter(function (t) { return t.jenis !== "belumTerimaLama" && (t.tingkat === "merah" || t.tingkat === "kuning"); }), m = u.filter(function (t) { return t.tingkat === "merah"; }).concat(u.filter(function (t) { return t.tingkat === "kuning"; })), lama = a.filter(function (t) { return t.jenis === "belumTerimaLama"; })[0];
    if (m.length) g[m[0].tingkat].push([x, m[0], m.length + (lama ? 1 : 0)]); else if (lama) g.terima.push([x, lama]); else g.cocok.push([x]);
  });
  const nama = function (x) { return pdE_(hbNamaPO_(x.idPurchaseOrder, x.artikel || x.produk)); }, siapa = function (x) { return pdE_(x.idPurchaseOrder) + (pdT_(x.namaKlien) ? ", " + pdE_(x.namaKlien) : ""); };
  const buka = function (x, kanan, ket) { return hbBaris_({ aksi: "hbOrder", v: "lapor|" + x.idPurchaseOrder, nama: nama(x), kanan: kanan, ket: ket }); };
  const baris = function (y) {
    const x = y[0], t = y[1], sel = (t.sel || []).slice(0, 3).map(function (s) { return pdE_(String(s).replace(/ (-?\d+)$/, " ($1)")); }), lebih = (t.sel || []).length - sel.length + (Number(t.lebih) || 0);
    return buka(x, hbBanyak_(t), '<span class="' + (t.tingkat === "merah" ? "pd-mrh" : "pd-kun") + '">' + hbKalimat_(t) + (sel.length ? ": " + sel.join(", ") + (lebih > 0 ? ", dan " + lebih + " lagi" : "") : "") + '</span>' + (y[2] > 1 ? " dan " + (y[2] - 1) + " hal lain" : "") + '<br>' + siapa(x));
  };
  const kiri = hbKartu_(pdGrup_("Harus diperbaiki", g.merah.length + " order", g.merah.map(baris).join(""), "pd-tl") + pdGrup_("Perlu ditelusuri", g.kuning.length + " order", g.kuning.map(baris).join("")) || pdKosong_("Tidak ada yang selisih", "Jumlah semua order yang dihitung cocok dari potong sampai kirim."));
  const terima = g.terima.length ? hbKartu_(hbKj_("Menunggu tanda terima", g.terima.length + " order") + '<p class="hb-ket">Jumlahnya cocok. Sudah dikirim lebih dari 7 hari, tapi belum dicatat diterima klien.</p>' +
    g.terima.map(function (y) { return buka(y[0], hbBanyak_(y[1]), (pdTgl_(y[0].kirimTerakhir) ? "dikirim " + pdTgl_(y[0].kirimTerakhir) + ", " : "") + siapa(y[0])); }).join("")) : "";
  const n = Number(H.seimbang) || 0, gagal = d.gagal || [];
  const cocok = hbKartu_((g.cocok.length ? pdGrup_("Jumlahnya cocok", g.cocok.length + " order", g.cocok.map(function (y) { const T = y[0].total || {}; return buka(y[0], pdN_(T.order) + " pcs", siapa(y[0]) + ", terkirim " + pdN_(T.kirim)); }).join(""))
    : n ? '<div class="pd-cttn hb-cck"><span>' + pdN_(n) + (g.merah.length + g.kuning.length + g.terima.length ? " order lain" : " order") + ' jumlahnya cocok semua.</span>' + pdTombol_("Lihat", "hbCocok", "", "pd-kc") + '</div>' : "") +
    (gagal.length ? hbCttn_('<span class="pd-kun">' + gagal.length + " order gagal dihitung:</span> " + gagal.map(pdE_).join("; ")) : "") + hbCttn_("Yang dihitung: semua order berjalan, dan yang selesai dalam " + HB_S.lps.hari + " hari terakhir. " + hbPada_(d.dihitungPada) + "."));
  return hbKabar_("lps") + (terima ? '<div class="hb-2"><div>' + kiri + '</div><div>' + terima + cocok + '</div></div>' : kiri + cocok);
}

/* ============================================================
 * RIWAYAT: catatan potong, pembagian, dan setoran dalam satu daftar
 * ============================================================ */

/** jenis -> [rute, tulisan saringan, kunci ID, jumlah, tanggal, pencatat]. Nama medannya berbeda di tiap ledger. */
const HB_JENIS = {
  cutting: ["getRiwayatCutting", "Potong", "idCutting", "totalPotong", "tanggalPotong", "dipotongOleh"],
  distribusi: ["getRiwayatDistribusi", "Bagi ke line", "idDistribusi", "totalQty", "tanggalSerah", "diserahkanOleh"],
  setoran: ["getRiwayatSetoran", "Setoran", "idSetoran", "total", "tanggal", "disetorkanOleh"]
};
const HB_BULAN = ["januari", "februari", "maret", "april", "mei", "juni", "juli", "agustus", "september", "oktober", "november", "desember"];
/** Dua rute mengirim "21 Desember 2026", satu mengirim 2026-12-21. */
function hbIso_(x) {
  const t = pdT_(x), m = /^(\d{1,2}) ([A-Za-z]+) (\d{4})/.exec(t), b = m ? HB_BULAN.indexOf(m[2].toLowerCase()) + 1 : 0;
  return b ? m[3] + "-" + String(b).padStart(2, "0") + "-" + m[1].padStart(2, "0") : /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : "";
}
function hbRiwMuat_(po, paksa) {
  const n = po ? HB_BATAS_PO : HB_S.riw.batas;
  Object.keys(HB_JENIS).forEach(function (j) { hbAmbil_("riw|" + po + "|" + j, HB_JENIS[j][0], { opsi: { idPurchaseOrder: po, batas: n } }, HB_UMUR_MS, paksa); });
}
/** Yang diketik menunjuk tepat satu order: catatannya diminta khusus, jadi yang lama pun ketemu. */
function hbRiwPO_() {
  const q = pdT_(HB_S.riw.cari); if (q.length < 4) return "";
  const a = pdUnik_([].concat(window.SP_DAFTAR_PO || [], window.SP_DAFTAR_PO_SELESAI || [], window.SP_DAFTAR_PO_BATAL || []).filter(function (p) { return pdCocokPO_(p, q); }).map(function (p) { return pdT_(p.idPurchaseOrder); }));
  return a.length === 1 ? a[0] : "";
}
function hbRiwBaris_(j, x) {
  const J = HB_JENIS[j], pr = pdT_(x.artikel).split(" / "), n = j === "setoran" ? pdNama_(x.artikel, x.style) : pr.length > 2 ? pdNama_(pr[pr.length - 2], pr[pr.length - 1]) : { nama: hbNamaPO_(pdT_(x.idPurchaseOrder), x.artikel), gaya: "" };
  const line = pdT_(x.idLine) ? pdLine_(x.idLine) : pdT_(x.namaLine), kembali = j === "setoran" ? x.jenisSetoran === "Dikembalikan" : j === "distribusi" && (x.status === "Dikembalikan" || !!x.pembalikDari);
  return { j: j, x: x, id: pdT_(x[J[2]]), po: pdT_(x.idPurchaseOrder), nama: n.nama || pdT_(x.idPurchaseOrder), gaya: n.gaya, warna: pdT_(x.warna), line: line, n: Number(x[J[3]]) || 0, tgl: hbIso_(x[J[4]]), oleh: pdT_(x[J[5]]), kembali: kembali, batal: x.status === "Dibatalkan",
    q: j === "setoran" ? Object.keys(x.sizeQty || {}).map(function (s) { return [s, Number(x.sizeQty[s]) || 0]; }) : (x.rincian || []).map(function (r) { return [r.size, Number(r.qty) || 0]; }) };
}
function hbRiwKet_(r) {
  const s = r.x.status, apa = r.j === "cutting" ? "Hasil potong" : (r.kembali && !r.x.pindahKe ? "Dikembalikan " : r.j === "setoran" ? "Disetor " : r.x.pindahKe ? "Dipindahkan dari " : r.x.pindahDari ? "Pindahan ke " : "Dibagi ke ") + (r.line || "line") + (r.x.pindahKe ? " ke " + r.x.pindahKe : r.x.pindahDari ? " dari " + r.x.pindahDari : "");
  return pdE_(apa) + (r.batal ? ", dibatalkan" : r.kembali ? "" : s === "Menunggu Konfirmasi" ? (r.j === "setoran" ? ", belum diterima finishing" : ", belum diterima line") : s === "Ada Selisih" ? ', <span class="pd-kun">jumlahnya selisih</span>' : "");
}
/** Boleh dibatalkan ("" = boleh), atau sebabnya tidak. Aturan yang sama dengan Riwayat lama dan daftar "Pembagian tercatat"; server penjaga sebenarnya. */
function hbKunciBatal_(r) {
  if (r.batal) return "Sudah dibatalkan.";
  if (r.j === "distribusi" && r.x.pembalikDari) return "Catatan otomatis dari pengembalian " + pdT_(r.x.pembalikDari) + ". Yang dibatalkan setoran itu, bukan catatan ini.";
  if (r.j === "distribusi" && r.x.pindahKe) return "Yang dibatalkan catatan line penerimanya. Yang ini ikut batal sendiri.";
  if (r.j === "distribusi" && (r.x.status === "Diterima" || r.x.status === "Ada Selisih")) return "Sudah diterima line, jadi tidak bisa dibatalkan.";
  if (!spBolehBatalRiwayat_(r.j, r.x)) return "Hanya bisa dibatalkan " + (r.j === "setoran" && r.line ? r.line : "bagian " + (SP_RIW_BAGIAN[r.j] || "-")) + ".";
  return "";
}
function hbRiwSemua_() {
  const S = HB_S.riw, q = pdT_(S.cari), po = hbRiwPO_(), sudah = {}, a = [];
  const tambah = function (p) { Object.keys(HB_JENIS).forEach(function (j) { ((hbX_("riw|" + p + "|" + j).d || {}).daftar || []).forEach(function (x) {
    const r = hbRiwBaris_(j, x), k = j + "|" + r.id; if (sudah[k] || (!p && !pdCocok_(q, [r.po, r.nama, r.gaya, pdT_(x.artikel), r.warna, r.line, r.id, r.oleh]))) return;
    sudah[k] = true; a.push(r);
  }); }); };
  if (po) tambah(po); tambah("");
  return a;
}
/** Sampai tanggal berapa daftarnya lengkap. Tiap rute hanya mengirim sekian catatan terakhir; yang paling dulu mentok menentukan. "" = tidak ada yang terpotong. */
function hbRiwLengkap_() {
  return Object.keys(HB_JENIS).filter(function (j) { return !HB_S.riw.jenis || j === HB_S.riw.jenis; }).map(function (j) {
    const a = (hbX_("riw||" + j).d || {}).daftar || []; if (a.length < HB_S.riw.batas) return "";
    return a.slice(-5).map(function (x) { return hbIso_(x[HB_JENIS[j][4]]); }).sort().pop();   // lima terakhir: satu catatan bertanggal mundur tidak ikut menentukan
  }).sort().pop() || "";
}
function hbRiwayat_() {
  const S = HB_S.riw, K = Object.keys(HB_JENIS), po = hbRiwPO_(), X = K.filter(function (j) { return !S.jenis || j === S.jenis; }).map(function (j) { return hbX_("riw||" + j); });
  const cip = '<div class="hb-ats">' + hbCip_("hbJenis", [["", "Semua"]].concat(K.map(function (j) { return [j, HB_JENIS[j][1]]; })), S.jenis, "Jenis catatan") + '</div>', gagal = X.filter(function (x) { return x.galat; })[0], tunggu = X.some(function (x) { return !x.d && !x.galat; });
  const galat = gagal ? pdUlangHtml_((X.some(function (x) { return x.d; }) ? "Sebagian catatan gagal dimuat. " : "") + gagal.galat, "hbUlang", "") : "";
  if (tunggu) return hbKartu_(cip + galat + spMuatHtml_("Memuat catatan..."));
  const lengkap = hbRiwLengkap_(), dalam = po ? K.map(function (j) { return hbX_("riw|" + po + "|" + j); }) : [];
  const a = hbRiwSemua_().filter(function (r) { return (!S.jenis || r.j === S.jenis) && (!lengkap || pdT_(S.cari) || r.tgl >= lengkap); });
  const hari = pdUnik_(a.map(function (r) { return r.tgl || "-"; })).sort().reverse();
  const isi = hari.map(function (h) {
    const g = a.filter(function (r) { return (r.tgl || "-") === h; }), u = pdUmur_(h);
    return pdGrup_(h === "-" ? "Tanpa tanggal" : u === 0 ? "Hari ini" : u === 1 ? "Kemarin" : pdTgl_(h), g.length + " catatan", g.map(hbRiwHtml_).join(""));
  }).join("");
  const kaki = dalam.some(function (x) { return x.jalan; }) ? hbCttn_("Mencari catatan order ini yang lebih lama...") : dalam.some(function (x) { return x.galat; }) ? pdUlangHtml_("Catatan yang lebih lama belum bisa dimuat.", "hbUlang", "")
    : po || !lengkap ? "" : '<button class="pd-lagi" data-pd="hbLama" data-v="" type="button">' + (pdT_(S.cari) ? "Cari di catatan yang lebih lama" : "Tampilkan catatan yang lebih lama") + '</button>';
  return hbKartu_(cip + galat + (isi || (gagal ? "" : pdKosong_(pdT_(S.cari) ? "Tidak ada yang cocok" : "Belum ada catatan", pdT_(S.cari) ? "Coba nomor order lengkap, nama artikel, warna, atau line." : "Hasil potong, pembagian ke line, dan setoran muncul di sini."))) + (X.some(function (x) { return x.jalan; }) ? hbCttn_("Memuat catatan terbaru...") : kaki));
}
function hbRiwHtml_(r) {
  const k = "riw|" + r.j + "|" + r.id, b = !!HB_S.buka[k], v = r.j + "|" + r.id, kunci = b ? hbKunciBatal_(r) : "", sebab = r.batal ? "" : kunci;
  return hbBaris_({ aksi: "hbLipat", v: k, lipat: true, buka: b, batal: r.batal, nama: pdE_(r.nama) + ' <i>' + pdE_([r.gaya, r.warna].filter(Boolean).join(" ")) + '</i>', kanan: pdN_(r.n) + " pcs", ket: hbRiwKet_(r) }) +
    (b ? '<div class="hb-det"><div class="hb-uk">' + r.q.map(function (x) { return '<span>' + pdE_(x[0]) + ' <b class="pd-num">' + pdN_(x[1]) + '</b></span>'; }).join("") + '</div><p>' + [pdE_(r.id), "order " + pdE_(r.po), r.oleh ? "dicatat " + pdE_(r.oleh) : ""].filter(Boolean).join(", ") + (pdT_(r.x.catatan) ? '<br>' + pdE_(r.x.catatan) : "") + (sebab ? '<br>' + pdE_(sebab) : "") + '</p><div class="hb-tmb">' +
      (r.j === "distribusi" && !r.batal && !r.kembali ? hbCetak_("", "Cetak SPK", "spk&id=" + encodeURIComponent(r.po) + "&line=" + encodeURIComponent(pdT_(r.x.idLine)) + "&batch=" + encodeURIComponent(r.id.split("-")[0]), "SPK " + (r.line || "line"), r.id) : "") +
      (kunci ? "" : pdTombol_("Batalkan catatan ini", "hbBatal", v)) + '</div></div>' : "");
}
/** Dipanggil spMuatRiwayat (sesudah pembatalan tersimpan, dan dari kode lama) -> true: daftar lamanya tidak dimuat. */
function hbRiwUlang_() { if (!HB_ADA) return false; if (window.SP_TAB === "riw" && PD_S.siap) { hbBasi_(); hbMuatHal_("riw"); hbGambar_(); } return true; }
/** Dipanggil spSwitchRiwayat (kotak Cari: "Riwayat, Hasil Cutting") -> true. */
function hbRiwJenis_(j) { if (!HB_ADA) return false; HB_S.riw.jenis = HB_JENIS[j] ? j : ""; hbGambar_(); return true; }

/* ============================================================
 * RINGKASAN QC
 * ============================================================ */

const HB_PERIODE = [["bulan_ini", "Bulan ini"], ["bulan_lalu", "Bulan lalu"], ["3_bulan", "3 bulan terakhir"], ["semua", "Semua waktu"]];
function hbPersen_(x) { return String(Math.round((Number(x) || 0) * 10) / 10).replace(".", ",") + "%"; }
function hbMutu_() {
  const tg = hbTunggu_("qc", "", "Memuat ringkasan QC..."); if (tg) return tg;
  const d = hbX_("qc").d, num = function (x) { return Number(x) || 0; }, kapan = HB_PERIODE.filter(function (p) { return p[0] === HB_S.qc.periode; })[0][1].toLowerCase(), po = HB_S.qc.po, cacat = num(d.totalCacat);
  const sesi = po ? hbSesi_(po) : "";
  if (!num(d.totalDiperiksa)) return hbKabar_("qc") + hbKartu_(pdKosong_("Belum ada yang diperiksa", "Tidak ada catatan QC " + (kapan === "semua waktu" ? "" : kapan + " ") + (po ? "untuk order ini." : "sama sekali."))) + sesi;
  const atas = hbKartu_(hbKj_("Yang ada cacatnya", kapan) + '<div class="hb-bsr"><b>' + hbPersen_(d.defectRateKeseluruhan) + '</b>' + (cacat ? pdN_(cacat) + " dari " + pdN_(d.totalDiperiksa) + " pcs yang diperiksa. " + pdN_(d.totalDiperbaiki) + " sudah dibetulkan, " + pdN_(d.totalAfkir) + " afkir." : "Tidak ada cacat yang dicatat dari " + pdN_(d.totalDiperiksa) + " pcs yang diperiksa.") + '</div>' +
    (d.perTahap || []).filter(function (t) { return num(t.diperiksa); }).map(function (t) { return hbIsi_("QC " + pdE_(t.tahap), pdN_(t.diperiksa) + " pcs diperiksa", hbPersen_(t.defectRate)); }).join(""));
  const jenis = (d.topJenisCacat || []).length ? hbKartu_(hbKj_("Cacat yang paling sering", "") + d.topJenisCacat.map(function (c) { return hbIsi_(pdE_(c.jenis), "", pdN_(c.jumlah) + " pcs"); }).join("")) : "";
  const pl = (d.perLine || []).slice().sort(function (x, y) { return num(y.defectRate) - num(x.defectRate) || num(y.diperiksa) - num(x.diperiksa); });
  const line = pl.length ? hbKartu_(hbKj_("Per line", cacat ? "terbanyak di atas" : "") + pl.map(function (l) { return hbIsi_(pdT_(l.idLine) ? pdE_(pdLine_(l.idLine)) : "Tanpa line", num(l.ditemukan) ? pdN_(l.ditemukan) + " dari " + pdN_(l.diperiksa) + " pcs, " + (num(l.afkir) ? pdN_(l.afkir) + " afkir" : "tidak ada afkir") : pdN_(l.diperiksa) + " pcs diperiksa", hbPersen_(l.defectRate)); }).join("")) : "";
  return hbKabar_("qc") + '<div class="hb-2"><div>' + atas + jenis + '</div><div>' + line + sesi + '</div></div>';
}
function hbSesi_(po) {
  const k = "qcpo|" + po, tg = hbTunggu_(k, "Semua pemeriksaan order ini", "Memuat pemeriksaan..."); if (tg) return tg;
  const a = hbX_(k).d.riwayat || [], n = HB_S.buka.sesi ? a.length : 12;
  return hbKartu_(hbKj_("Semua pemeriksaan order ini", a.length + " catatan") + (a.length ? a.slice(0, n).map(function (x) {
    const c = [Number(x.qtyCacat) ? pdN_(x.qtyCacat) + " cacat" : "", Number(x.qtyDitahan) ? pdN_(x.qtyDitahan) + " ditahan" : "", Number(x.qtyAfkir) ? pdN_(x.qtyAfkir) + " afkir" : ""].filter(Boolean).join(", ");
    return hbIsi_("QC " + pdE_(x.tahap) + ", " + (pdTgl_(hbIso_(x.tanggalIso || x.tanggal)) || "tanpa tanggal"), [pdE_(x.warna), pdT_(x.idLine) ? pdE_(pdLine_(x.idLine)) : "", pdN_(x.qtyLolos) + " lolos", c].filter(Boolean).join(", "), Number(x.qtyDiperiksa) ? pdN_(x.qtyDiperiksa) + " pcs" : "susulan");
  }).join("") + (a.length > n ? '<button class="pd-lagi" data-pd="hbLipat" data-v="sesi" type="button">Tampilkan ' + (a.length - n) + ' lagi</button>' : "") : hbCttn_("Belum ada.")));
}

const HB_HAL = { lprselisih: hbSelisih_, riw: hbRiwayat_, qcring: hbMutu_ };

/* ---------- bilah saringan ---------- */

function hbPilTombol_(aksi, teks) { return '<button class="pd-pil" data-pd="' + aksi + '" type="button"><span>' + teks + '</span>' + pdIkon_("bawah", 14) + '</button>'; }
/** Digambar ulang hanya kalau susunannya berubah, supaya ketikan tidak terputus. */
function hbAlat_() {
  const j = document.getElementById("pd-jejak"); if (!j) return;
  let el = document.getElementById("hb-alat");
  if (!el) { el = document.createElement("div"); el.id = "hb-alat"; el.className = "pd-panel"; j.parentNode.insertBefore(el, j.nextSibling); }
  const t = window.SP_TAB, ph = "Cari order, warna, atau line";
  const h = !hbHal_(t) || !PD_S.siap ? "" : t === "riw" ? '<div class="pd-cari">' + pdIkon_("cari", 16) + '<input id="hb-cari" type="search" aria-label="' + ph + '" placeholder="' + ph + '" autocomplete="off" enterkeyhint="search" data-hb-cari="1"></div>'
    : t === "lprselisih" ? hbPilTombol_("hbHari", HB_S.lps.hari + " hari terakhir") : hbPilTombol_("hbPeriode", HB_PERIODE.filter(function (p) { return p[0] === HB_S.qc.periode; })[0][1]) + hbPilTombol_("hbQcPO", HB_S.qc.po ? pdE_(hbNamaPO_(HB_S.qc.po)) : "Semua order");
  if (el.__hb === h) return;
  el.innerHTML = h; el.__hb = h;
  const i = document.getElementById("hb-cari"); if (i) i.value = HB_S.riw.cari;
}

/* ---------- kartu pilihan dan aksi ---------- */

if (HB_ADA) {
  /** Pilihan pendek yang melayang. m: { judul, siapa, a: [[nilai, tulisan]], kini, aksi }. */
  PD_KARTU.hbPilih = function (m) {
    return { judul: m.judul, siapa: m.siapa, isi: '<div class="pd-kisi">' + m.a.map(function (x) { return '<button aria-pressed="' + (x[0] === m.kini) + '" data-pd="' + m.aksi + '" data-v="' + pdE_(x[0]) + '" type="button">' + x[1] + '</button>'; }).join("") + '</div>' };
  };
  Object.assign(PD_AKSI, {
    hbSisi: function (v) { if (!HB_SISI.some(function (x) { return x[0] === v; })) return; HB_S.sisi = v; hbMuatSisi_(PD_S.order); pdGambarOrder_(); pdPutar_(); },
    hbWarna: function (v) { HB_S.warna[PD_S.order] = v; pdGambarOrder_(); },
    hbLipat: function (k) { HB_S.buka[k] = !HB_S.buka[k]; hbGambar_(); },
    /** Coba lagi, Hitung ulang: yang sedang tampil saja. */
    hbUlang: function () {
      const t = window.SP_TAB, r = HB_RUTE[HB_S.sisi], po = PD_S.order;
      if (t === "pdorder") { if (r && po) hbAmbil_(hbKunciOrder_(po), r[0], r[1](po), r[2], true); } else hbMuatHal_(t, true);
      hbGambar_();
    },
    /** "bagian|PO": buka order itu di tab Order, di bagian yang diminta. */
    hbOrder: function (v) { const a = v.split("|"), po = a.slice(1).join("|"); if (!po) return; HB_S.sisi = a[0]; if (window.SP_TAB === "pdorder") { PD_AKSI.order(po); return; }   // menekan tab yang sudah terbuka = kembali ke daftarnya
      PD_S.order = po; spSwitchTab("pdorder"); if (!pdLebar_()) window.scrollTo(0, 0); },
    hbHari: function () { pdMlBuka_({ j: "hbPilih", judul: "Order yang selesai dalam", siapa: "Order yang masih berjalan selalu ikut dihitung.", a: HB_HARI.map(function (h) { return [String(h), h + " hari terakhir"]; }), kini: String(HB_S.lps.hari), aksi: "hbHariKe" }); },
    hbHariKe: function (v) { pdMlTutup_(); if (HB_HARI.indexOf(Number(v)) === -1 || Number(v) === HB_S.lps.hari) return; HB_S.lps.hari = Number(v); hbX_("lps").d = null; hbMuatHal_("lprselisih", true); hbGambar_(); },
    hbCocok: function () { HB_S.lps.semua = true; hbMuatHal_("lprselisih", true); hbGambar_(); },
    hbPeriode: function () { pdMlBuka_({ j: "hbPilih", judul: "Pemeriksaan kapan?", a: HB_PERIODE, kini: HB_S.qc.periode, aksi: "hbPeriodeKe" }); },
    hbPeriodeKe: function (v) { pdMlTutup_(); if (!HB_PERIODE.some(function (p) { return p[0] === v; })) return; HB_S.qc.periode = v; hbX_("qc").d = null; hbMuatHal_("qcring", true); hbGambar_(); },
    hbQcPO: function () { pdMlBuka_({ j: "pilih", aksi: "hbQcPOKe", judul: "Order yang mana?", atas: HB_S.qc.po ? pdTombol_("Semua order", "hbQcPOKe", "", "pd-ut") : "", nama: "", tahap: "", cari: "", selesai: true }); },
    hbQcPOKe: function (po) { pdMlTutup_(); hbQcSatu_(po); hbMuatHal_("qcring", true); hbGambar_(); },
    hbJenis: function (v) { HB_S.riw.jenis = v; hbGambar_(); },
    hbLama: function () { HB_S.riw.batas *= 3; hbRiwMuat_("", true); hbGambar_(); },
    hbBatal: function (v) {
      const r = hbRiwSemua_().filter(function (x) { return x.j + "|" + x.id === v; })[0]; if (!r) return;
      const k = hbKunciBatal_(r); if (k) { pdKabar_(k); return; }
      window.SP_RIW_JENIS = r.j; window.SP_RIW = [r.x]; spBatalkanCatatan(0);   // kartu alasan, rute, dan penyegarannya milik simpro-spk.js
    }
  });
  document.addEventListener("input", function (ev) {
    const t = ev.target; if (!t || !t.hasAttribute || !t.hasAttribute("data-hb-cari")) return;
    HB_S.riw.cari = t.value; hbGambar_();
    clearTimeout(HB_CARI_JAM); HB_CARI_JAM = setTimeout(function () { const po = hbRiwPO_(); if (po && window.SP_TAB === "riw") { hbRiwMuat_(po); hbGambar_(); } }, 500);
  });
}
