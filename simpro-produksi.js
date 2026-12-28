/* ============================================================
 * HALAMAN PRODUKSI: PEKERJAAN, ORDER, SEMUA MENU (16 Des 2026; butuh gs yang punya rute getSiapPackingSemua)
 * ============================================================
 * Pilihan Femri dari empat pratinjau ("Pakai opsi D, lanjut bangun"):
 *   Pekerjaan   semua yang MENUNGGU dikerjakan, lintas order, dikelompokkan per jenis. Staf langsung melihat bagiannya sendiri.
 *   Order       satu order dari pola sampai kirim, dengan tombol di langkah yang sedang berjalan. Sejak 21 Des 2026 juga Rincian, Kiriman, dan Laporannya
 *               (simpro-halaman-baca.js).
 *   Semua menu  ke-35 subtab lama, dibagi menurut keperluannya: Mencatat dan Melihat. Isinya tidak berubah, yang berubah cara membukanya.
 *
 * TIDAK ADA RUMUS ANGKA DI SINI. Tiap angka datang jadi dari rute yang dipakai subtab lamanya (tabel PD_SUMBER dan pdMuatPO_), dan tiap
 * simpanan memakai rute serta bentuk kiriman yang sama dengan form lamanya. Kalau dua layar berbeda angka, cacatnya di pemuatan, bukan rumus.
 *
 * SAMBUNGAN KE simpro-spk.js, semuanya ber-typeof (tanpa berkas ini halamannya kembali ke bilah 13 fase):
 *   spRenderFase_ -> pdRenderTab_ | spRenderSub_ -> PD_TAB | spSwitchTabInti_ -> pdPanel_, pdBuka_ | pendaratan -> pdMendarat_
 *   daftar PO tiba -> pdKabarPO_ | pengajuan order tiba -> pdKabarAjuan_ | form mana pun menyimpan -> pdBasi_ | spMasukPanel_ -> PD_TAB
 * KE simpro-global.js: RJD_CARI_TUJUAN (tiga tab), RJD_CARI_TEMPAT "jalan" -> pdBukaPO_, dan "Potongan diambil klien" -> pdBukaKlien_.
 *
 * DIMUAT SEBELUM simpro-spk.js: pernyataan tingkat atas di sini tidak boleh membaca apa pun milik berkas itu, dan pdRenderTab_, pdPanel_,
 * pdBuka_ dipanggil sekali dari spInitDuaTingkat_ DI TENGAH evaluasi spk -- sebelum PD_S.siap ketiganya tidak menembak server.
 *
 * HAK: mengisi atau tidak mengikuti subtab pemilik formnya (spTabEditBoleh_), diperiksa di jalur aksinya. Server tetap penjaga sebenarnya.
 * PENJAGA: uji/jalan239.py.
 * ============================================================ */

const PD_TAB = { pdkerja: "Pekerjaan", pdorder: "Order", pdmenu: "Semua menu" };

/** k = kunci; bag = bagian yang mengerjakan; tab = subtab lama pemilik formnya; massal = bisa dicentang banyak; satu = dibuka satu per satu;
 * jarang = baru disebut kalau memang ada isinya; buka = aksi pembuka kartunya (diisi simpro-form-produksi.js; tanpa berkas itu, subtab lamanya yang dibuka). */
const PD_KERJA = [
  { k: "proof", bag: "Order", n: "Proofing pengajuan order", tab: "ordermasuk", sumber: "ajuan", satu: "Proofing" },
  { k: "baru", bag: "Order", n: "Cek klien baru", tab: "ordermasuk", sumber: "ajuan", satu: "Cek klien" },
  { k: "potong", bag: "Cutting", n: "Catat hasil potong", tab: "cutting", sumber: "potong", satu: "Catat" },
  { k: "potongulang", bag: "Cutting", n: "Potong ulang yang cacat", tab: "cutting", sumber: "potong", satu: "Catat", jarang: true },
  { k: "bagi", bag: "PPIC", n: "Bagi potongan ke line", tab: "bagi", sumber: "bagi", satu: "Bagi" },
  { k: "siapkan", bag: "Loading", n: "Siapkan potongan untuk line", tab: "siapkan", sumber: "siapkan", massal: "Tandai sudah disiapkan" },
  { k: "tline", bag: "Sewing", n: "Terima potongan di line", tab: "konfpot", sumber: "tline", massal: "Terima sesuai" },
  { k: "tfin", bag: "Finishing", n: "Terima setoran di finishing", tab: "konfset", sumber: "tfin", massal: "Terima sesuai" },
  { k: "periksa", bag: "QC", n: "Periksa hasil jahit", tab: "qc", sumber: "periksa", satu: "Periksa" },
  { k: "tahan", bag: "QC", n: "Cacat yang masih dibetulkan", tab: "qc", sumber: "periksa", satu: "Catat", jarang: true },
  { k: "packing", bag: "Packing", n: "Packing yang lolos QC", tab: "kemas", sumber: "packing", satu: "Packing" },
  { k: "draf", bag: "Packing", n: "Packing yang belum ditutup", tab: "kemas", sumber: "packing", satu: "Lanjutkan", jarang: true }
];
const PD_BAGIAN = ["Order", "Cutting", "PPIC", "Loading", "Sewing", "Finishing", "QC", "Packing"];
/** Kolom Bagian staf -> bagian di layar ini. Yang tidak tercantum (pola) belum punya antrean: mereka melihat semua bagian. */
const PD_BAGIAN_STAF = { cutting: "Cutting", ppic: "PPIC", loading: "Loading", sewing: "Sewing", finishing: "Finishing", qc: "QC", gudang: "Packing", packing: "Packing" };
/** Nilai kolom tahap order (TAHAP_PRODUKSI_V2 di server) -> nama pendek di garis tujuh langkah. Yang tidak tercantum = belum mulai. */
const PD_TAHAP = [["Pola & Marker", "Pola"], ["Sampel", "Sampel"], ["Cutting & Interlining", "Cutting"], ["Loading", "Loading"], ["Sewing", "Sewing"], ["QC & Finishing", "Finishing"], ["Packing & Kirim", "Packing"]];
/** "+ Catat": [judul, [[subtab, tulisan, tahap order yang didahulukan], ...]]. */
const PD_CATAT = [
  ["Potong", [["gelar", "Gelaran", "Cutting"], ["cutting", "Hasil potong", "Cutting"]]],
  ["Line", [["bagi", "Bagi ke line", "Loading"], ["setor", "Setoran ke finishing", "Sewing"]]],
  ["Mutu", [["qcpot", "QC potong", "Cutting"], ["qcjahit", "QC jahit", "Sewing"], ["qc", "QC finishing", "Finishing"], ["btj", "BTJ", "Finishing"]]],
  ["Gudang", [["kemas", "Packing", "Packing"], ["terima", "Terima barang", ""]]]
];
const PD_SEGAR_MS = 3 * 60 * 1000;      // data semuda ini tidak diminta lagi saat tabnya dibuka
const PD_SEGAR_LAMA_MS = 15 * 1000;     // kembali dari form lama: hampir pasti ada yang baru disimpan

const PD_S = { cari: { pdkerja: "", pdorder: "" }, bagian: null, buka: "", rinci: "", semua: {}, pilih: {}, order: "", siap: false, tabKini: "", asal: "pdmenu", terakhir: "", nama: "", sisi: "", lipat: {}, daftar: "berjalan" };
const PD_D = {};      // sumber -> { baris, jalan, jam, basi, galat, catatan }; jam 0 = belum pernah tiba, basi = ada yang menyimpan sesudahnya
const PD_O = {};      // PO -> { rantai | kuantitas | tahap | packing: { d, jalan, galat }, jam }
let PD_ML = null;     // kartu melayang yang terbuka: { j: nama di PD_KARTU, ...isinya }
let PD_SETOR = null;  // kartu setoran yang terakhir dikirim; jawabannya belum pasti = dibuka lagi apa adanya, dengan ID Permintaan yang sama

/* ---------- pembantu kecil ---------- */

const PD_IKON = {
  segar: ["M21 12a9 9 0 1 1-2.64-6.36", "M21 3v6h-6"], cari: ["M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14", "M20 20l-4-4"], bawah: ["M6 9l6 6l6-6"], kanan: ["M9 6l6 6l-6 6"], kiri: ["M15 6l-6 6l6 6"],
  tutup: ["M6 6l12 12", "M18 6L6 18"], tambah: ["M12 5v14", "M5 12h14"], centang: ["M5 12.5l4.5 4.5L19 7.5"], saring: ["M4 7h16", "M7 12h10", "M10 17h4"], tanya: ["M9 9.5a3 3 0 1 1 4.4 2.6c-.9.5-1.4 1-1.4 2", "M12 17.5v.1"],
  kunci: ["M7 11V8a5 5 0 0 1 10 0v3", "M6 11h12v9H6z"]
};
function pdIkon_(n, u, w) {
  return '<svg aria-hidden="true" width="' + (u || 18) + '" height="' + (u || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 2) +
    '" stroke-linecap="round" stroke-linejoin="round">' + PD_IKON[n].map(function (d) { return '<path d="' + d + '"></path>'; }).join("") + '</svg>';
}
function pdT_(x) { return String(x === null || x === undefined ? "" : x).trim(); }
function pdE_(x) { return rjdEscapeHtml_(pdT_(x)); }
function pdN_(n) { return (Number(n) || 0).toLocaleString("id-ID"); }
function pdJml_(a) { return a.reduce(function (t, x) { return t + (Number(x.pcs) || 0); }, 0); }
function pdLebar_() { return window.matchMedia("(min-width:1000px)").matches; }
function pdJam_(ms) { const t = new Date(ms); return String(t.getHours()).padStart(2, "0") + "." + String(t.getMinutes()).padStart(2, "0"); }
const PD_BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
function pdTgl_(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(pdT_(iso));
  return m ? Number(m[3]) + " " + PD_BULAN[Number(m[2]) - 1] + (m[1] === String(new Date().getFullYear()) ? "" : " " + m[1]) : "";
}
function pdUmur_(iso) { return /^\d{4}-\d{2}-\d{2}/.test(pdT_(iso)) ? spSiapkanUmur_(pdT_(iso).slice(0, 10)) : null; }
function pdKapan_(x) { return x.hari === null ? "tanpa tanggal" : x.hari < 0 ? pdTgl_(x.tgl) : x.hari === 0 ? "hari ini" : x.hari === 1 ? "kemarin" : x.hari + " hari lalu"; }
/** Deadline -> { t: tulisan, w: kelas warna, h: sisa hari (null = tanpa deadline) }. */
function pdTarget_(iso) {
  const h = spSisaHari_(iso);
  if (h === null) return { t: "tanpa deadline", w: "", h: null };
  return { h: h, t: h < 0 ? "telat " + (-h) + " hari" : h === 0 ? "hari ini" : h === 1 ? "besok" : h + " hari lagi", w: h < 0 ? "pd-mrh" : h <= 3 ? "pd-kun" : "" };
}
/** Semua kata harus ada: "relia mawar" ketemu Dress Relia di Line Mawar. */
function pdCocok_(q, medan) {
  const k = pdT_(q).toLowerCase(); if (!k) return true;
  const t = medan.join(" ").toLowerCase();
  return k.split(/\s+/).every(function (w) { return t.indexOf(w) !== -1; });
}
function pdBoleh_(tab) { return typeof spTabEditBoleh_ !== "function" || spTabEditBoleh_(tab); }
function pdBisaOrder_() { return typeof spBisaOrderMasuk_ === "function" && !!spBisaOrderMasuk_(); }
function pdQcPotongIkut_() { return !!pdJ_("potong").buka && pdBoleh_("cutting"); }   // simpro-hasil-potong.js terpasang, dan bagian ini yang mengisinya
function pdJ_(k) { return PD_KERJA.filter(function (j) { return j.k === k; })[0]; }
function pdPanelEl_(t) { return document.getElementById("sp-panel-" + t); }

/** Nama barang: artikel di depan, style menyusul kalau belum termuat di nama artikelnya. */
function pdNama_(artikel, style) {
  const a = pdT_(artikel), s = pdT_(style);
  return a ? { nama: a, gaya: s && a.toLowerCase().indexOf(s.toLowerCase()) === -1 ? s : "" } : { nama: s, gaya: "" };
}
function pdPO_(id) {
  const k = pdT_(id), f = function (p) { return pdT_(p.idPurchaseOrder) === k; };
  return (window.SP_DAFTAR_PO || []).filter(f)[0] || (window.SP_DAFTAR_PO_SELESAI || []).filter(f)[0] || (window.SP_DAFTAR_PO_BATAL || []).filter(f)[0] || null;
}
/** Daftar PO mengirim label "Artikel / Style" per barang; yang pertama jadi nama, sisanya dihitung. */
function pdNamaPO_(p, id) {
  const a = [].concat((p && p.artikel) || []).filter(Boolean);
  if (!a.length) return { nama: pdT_((p && p.idPurchaseOrder) || id), gaya: "" };
  const b = String(a[0]).split(" / "), nama = b.shift();
  return { nama: nama + (a.length > 1 ? " +" + (a.length - 1) : ""), gaya: b.join(" / ") };
}
function pdLine_(id) {
  const k = pdT_(id), l = (window.SP_DAFTAR_LINE || []).filter(function (x) { return pdT_(x.idLine) === k; })[0];
  return l ? pdT_(l.namaLine) : k;
}
function pdSize_(q) { return Object.keys(q || {}).filter(function (s) { return Number(q[s]) > 0; }).map(function (s) { return pdE_(s) + " " + pdN_(q[s]); }).join(" &#183; "); }
/** Baris antrean boleh datang lebih dulu daripada daftar PO, jadi klien dan nama cadangannya dicari saat digambar. */
function pdRupa_(x) {
  const p = x.po ? pdPO_(x.po) : null, n = x.nama ? x : pdNamaPO_(p, x.po);
  return { nama: n.nama || x.po, gaya: n.gaya, klien: x.klien || pdT_(p && p.namaKlien) };
}

function pdSebut_(x) { return [pdRupa_(x).nama, x.warna, x.line].filter(Boolean).join(", "); }

/** Menulis ulang hanya kalau isinya memang lain, dan fokus papan ketik tetap di tombol yang sama. */
function pdTulis_(el, html) {
  if (!el || el.__pdHtml === html) return;
  const kunci = function (x) { return [x.getAttribute("data-pd"), x.getAttribute("data-v"), x.getAttribute("data-pd-cek"), x.getAttribute("data-id")].join("|"); };
  const f = document.activeElement, k = f && f !== el && el.contains(f) ? kunci(f) : "";
  el.innerHTML = html; el.__pdHtml = html;
  if (!k) return;
  const b = Array.from(el.querySelectorAll("[data-pd],[data-pd-cek]")).filter(function (x) { return kunci(x) === k; })[0];
  if (b) b.focus({ preventScroll: true });
}

let PD_KABAR_JAM = 0;
/** Kabar singkat di dasar layar. Yang harus dibaca sampai selesai (sebagian gagal, perlu admin) memakai pdKabarTetap_. */
function pdKabar_(teks) {
  let k = document.getElementById("pd-kabar");
  if (!k) { k = document.createElement("div"); k.id = "pd-kabar"; k.setAttribute("role", "status"); document.body.appendChild(k); }
  k.textContent = teks;
  clearTimeout(PD_KABAR_JAM); PD_KABAR_JAM = setTimeout(function () { k.textContent = ""; }, 5000);
}
function pdKabarTetap_(judul, teks, baris) { pdMlBuka_({ j: "kabar", judul: judul, teks: teks, baris: baris || [] }); }

/** Tulis ke server -> { h } kalau diterima, { teks, jawab: jawaban utuhnya } kalau ditolak, { teks, putus: true } kalau jawabannya tidak sampai (belum pasti tersimpan). */
function pdKirim_(action, payload) {
  return fetch(SP_API_URL, { method: "POST", body: JSON.stringify({ idToken: SP_ID_TOKEN, action: action, payload: payload }) })
    .then(function (r) { return r.json(); }, spTandaiJaringan_)
    .then(function (h) { return h && h.success ? { h: h } : { teks: (h && h.error) || "Ditolak server tanpa keterangan.", jawab: h || {} }; },
      function (e) { return { teks: spPesanGalat_(e, "Simpan"), putus: !!(e && e.spJaringan) }; })
    .then(function (r) { if (document.getElementById("rjd-sesi-habis")) pdMlTutup_(); return r; });   // lapisan "login ulang" ada di bawah kartu: kartunya yang mengalah
}
/** Sesi diperiksa sebelum mengirim. Lapisan "login ulang" tertutup kartu melayang, jadi kartunya ditutup dulu. */
function pdSesi_() { if (spSesiSiap_()) return true; pdMlTutup_(); return false; }
/** Baca dari server; galatnya dilempar supaya satu .catch di pemanggil menerjemahkannya. */
function pdBaca_(action, isi) {
  return fetch(SP_API_URL, { method: "POST", body: JSON.stringify(Object.assign({ idToken: SP_ID_TOKEN, action: action }, isi)) })
    .then(function (r) { return r.json(); }, spTandaiJaringan_)
    .then(function (d) { if (!d || !d.success) throw new Error((d && d.error) || "Server menolak tanpa keterangan."); return d; });
}

/* ---------- sumber data pekerjaan ---------- */

function pdBaris_(id, x, pcs, tgl) {
  const n = pdNama_(x.artikel, x.style);
  return { id: pdT_(id), po: pdT_(x.idPurchaseOrder), nama: n.nama, gaya: n.gaya, klien: "", line: pdT_(x.namaLine) || (x.idLine ? pdLine_(x.idLine) : ""), idLine: pdT_(x.idLine),
    warna: pdT_(x.warna), size: x.sizeQty || {}, pcs: Number(pcs) || 0, tgl: pdT_(tgl), hari: pdUmur_(tgl), asli: x };
}
function pdUnik_(a) { return a.filter(function (x, i) { return x && a.indexOf(x) === i; }); }
function pdIsiDraf_(x) { const n = Number(x.tanpaKarung) || 0; return (x.susulanUntukSJ ? "susulan " + pdT_(x.susulanUntukSJ) + ", " : "") + pdN_(x.plastik) + " plastik, " + (n ? (n < Number(x.plastik) ? pdN_(n) + " " : "") + "belum masuk karung" : "sudah di karung semua"); }
/** Satu order berisi beberapa warna ({ idPurchaseOrder, sejak, warna: [...] }) jadi satu baris. */
function pdBarisAntre_(x, pcs) {
  const w = x.warna || [], a = pdUnik_(w.map(function (y) { return pdT_(y.artikel) || pdT_(y.style); }));
  return pdBaris_(x.idPurchaseOrder, { idPurchaseOrder: x.idPurchaseOrder, artikel: a[0] ? a[0] + (a.length > 1 ? " +" + (a.length - 1) : "") : "", warna: pdUnik_(w.map(function (y) { return pdT_(y.warna); })).join(", ") }, pcs, x.sejak);
}
/** Order yang gagal dihitung, dan yang sisanya terlalu kecil untuk ditagih: disebut di atas daftarnya. n = nama angkanya di jawaban server. */
function pdCatatanDaftar_(d, n) {
  const g = d.gagal || [], k = (d.daftar || []).filter(function (x) { return x.kecil; });
  return (g.length ? g.length + " order gagal dihitung: " + g.map(function (x) { return x.idPurchaseOrder; }).join(", ") + ". " : "") +
    (k.length ? "Tidak ikut dihitung karena sisanya di bawah 1%: " + k.map(function (x) { return x.idPurchaseOrder + " (" + pdN_(x[n]) + " pcs)"; }).join(", ") + "." : "");
}
/** Rute dan bentuknya sama dengan subtab lama masing-masing: siapkan, konfpot, konfset, qc. `packing`, `bagi`, dan `potong` = rute baru. */
const PD_SUMBER = {
  potong: { aksi: "getPotongBelumDicatat", isi: { payload: {} }, baris: function (d) {   // sudah digelar belum dicatat hasil potongnya, dan cacat yang menunggu diganti (simpro-hasil-potong.js)
    return (d.daftar || []).filter(function (x) { return !x.kecil; }).map(function (x) { const b = pdBarisAntre_(x, x.belum); b.kerja = "potong"; return b; })
      .concat((d.ulang || []).map(function (x) { const b = pdBaris_(x.idQC, x, x.pcs, x.sejak); b.size = x.size || {}; b.kerja = "potongulang"; return b; }));
  }, catatan: function (d) { return pdCatatanDaftar_(d, "belum"); } },
  bagi: { aksi: "getPotonganBelumDibagi", isi: {}, baris: function (d) {   // rute baru; `pegang` (pcs di tangan tiap line) dipakai kartu Bagi ke line
    pdData_("bagi").pegang = d.pegang || {};
    return (d.daftar || []).filter(function (x) { return !x.kecil; }).map(function (x) { return pdBarisAntre_(x, x.siap); });
  }, catatan: function (d) { return pdCatatanDaftar_(d, "siap"); } },
  siapkan: { aksi: "getPerluDisiapkan", isi: { opsi: {} }, baris: function (d) { return (d.baris || []).map(function (x) { return pdBaris_(x.idDistribusi, x, x.totalQty, x.tanggalSerah); }); } },
  tline: { aksi: "getMenungguKonfirmasi", isi: { idLine: "" }, baris: function (d) { return (d.daftar || []).map(function (x) { return pdBaris_(x.idDistribusi, x, x.totalQty, x.tanggalSerahIso); }); } },
  tfin: { aksi: "getSetoranMenunggu", isi: { opsi: { idLine: "" } }, baris: function (d) { return (d.daftar || []).map(function (x) { return pdBaris_(x.idSetoran, x, x.total, x.tanggal); }); } },
  periksa: { aksi: "getSetoranBelumQC", isi: {}, baris: function (d) {
    return (d.daftar || []).filter(function (x) { return Number(x.tersedia) > 0; }).map(function (x) {
      const b = pdBaris_([x.idPurchaseOrder, x.brand, x.artikel, x.style, x.warna].join("|"), x, x.tersedia, x.tanggalTertua);
      b.line = pdUnik_((x.setoran || []).map(function (s) { return pdLine_(s.idLine); })).join(", ");
      b.kerja = "periksa"; return b;
    }).concat((d.ditahan || []).map(function (x) {   // gs @521; sebelum itu kosong
      const b = pdBaris_(["tahan", x.idPurchaseOrder, x.brand, x.artikel, x.style, x.warna, x.idLine].join("|"), x, x.terbuka, x.sejak);
      b.kerja = "tahan"; b.line = pdLine_(x.idLine); return b;
    }));
  } },
  packing: { aksi: "getSiapPackingSemua", isi: { payload: {} }, baris: function (d) {
    return (d.daftar || []).map(function (x) {
      const b = pdBarisAntre_(x, x.siap); b.kerja = "packing"; b.asli = x; return b;
    }).concat((d.draf || []).map(function (x) {   // gs @521: packing yang sudah berisi plastik tapi belum ditutup; begitu semuanya masuk plastik, ordernya tidak "siap" lagi dan tanpa baris ini hilang dari daftar
      const b = pdBaris_("draf|" + x.idPacking, { idPurchaseOrder: x.idPurchaseOrder, warna: pdIsiDraf_(x) }, x.pcs, x.sejak);
      b.kerja = "draf"; b.asli = x; return b;
    }));
  }, catatan: function (d) {
    const g = d.gagal || [];
    return g.length ? g.length + " order gagal dihitung: " + g.map(function (x) { return x.idPurchaseOrder; }).join(", ") + "." : "";
  } }
};
function pdData_(s) { return PD_D[s] || (PD_D[s] = { baris: [], jalan: false, jam: 0, basi: false, galat: "", catatan: "" }); }

/** Satu pengajuan dari OM_DAFTAR, dibentuk untuk baris: tab Pekerjaan (pdOlahAjuan_) dan pilihan Pengajuan di tab Order (pdAjuanTampil_). */
function pdAjuanIsi_(g) {
  const item = g.items || [], grup = rjdGroupOrderItems_(item), n = grup.length ? pdNama_(grup[0].artikel, grup[0].style) : { nama: "", gaya: "" };
  const ms = Date.parse(g.waktuDiajukan), tgl = isNaN(ms) ? "" : new Date(ms + 7 * 3600000).toISOString().slice(0, 10);   // jam server UTC -> tanggal WIB
  const warna = pdUnik_(item.map(function (it) { return pdT_(it.warna); }).filter(Boolean));
  return { id: pdT_(g.idOrderRequest), nama: (n.nama || "(item belum bernama)") + (grup.length > 1 ? " +" + (grup.length - 1) : ""), gaya: n.gaya,
    klien: pdT_(g.namaKlien) || pdT_(g.namaPerusahaanBaru) || "(tanpa nama)", warna: warna, pcs: item.reduce(function (t, it) { return t + (Number(rjdTotalQtyWarna_(it)) || 0); }, 0),
    tgl: tgl, hari: pdUmur_(tgl), asli: g };
}
/** Pengajuan order sudah dimuat halaman ini untuk lencana (OM_DAFTAR); di sini hanya dibentuk jadi baris. */
function pdOlahAjuan_() {
  return (window.OM_DAFTAR || []).filter(function (g) { return g.status === "Pending" || g.status === "Menunggu Verifikasi Klien Baru"; }).map(function (g) {
    const x = pdAjuanIsi_(g);
    return { id: x.id, kerja: g.status === "Pending" ? "proof" : "baru", po: "", nama: x.nama, gaya: x.gaya, klien: x.klien, line: "", idLine: "", warna: x.warna.join(", "), size: {},
      pcs: x.pcs, tgl: x.tgl, hari: x.hari, asli: g };
  });
}
/** Dipanggil simpro-spk.js sesudah daftar pengajuan tiba atau gagal (juga sesudah disetujui, ditolak, dihapus dari kartunya). */
function pdKabarAjuan_(berhasil) {
  setTimeout(function () {   // lepas dari rantai pemanggilnya: cacat di sini tidak boleh dilaporkan sebagai "pengajuan gagal dimuat"
    const D = pdData_("ajuan"); D.jalan = false;
    if (berhasil) { D.baris = pdOlahAjuan_(); D.jam = Date.now(); D.galat = ""; } else D.galat = "Daftar pengajuan gagal dimuat.";
    pdSegarkan_();
  }, 0);
}

function pdMuatSumber_(s, paksa, umurMs) {
  const D = pdData_(s);
  if (!paksa && (D.jalan || (D.jam && !D.galat && !D.basi && Date.now() - D.jam < (umurMs || PD_SEGAR_MS)))) return;
  D.jalan = true; D.galat = ""; D.basi = false; pdPutar_();
  if (s === "ajuan") { if (!window.SP_OM_JALAN) spMuatOrderMasuk_(true); return; }   // pendaratan sudah memintanya untuk lencana: jawabannya yang ditunggu, bukan diminta dua kali
  const S = PD_SUMBER[s], urut = spMuatMulai_("pd_" + s);
  pdBaca_(S.aksi, S.isi).then(function (d) {
    if (spMuatBasi_("pd_" + s, urut)) return false;
    D.baris = S.baris(d); D.catatan = S.catatan ? S.catatan(d) : ""; D.jam = Date.now(); D.jalan = false;
    const P = PD_S.pilih[s] || {}, ada = {};
    D.baris.forEach(function (x) { ada[x.id] = true; });
    Object.keys(P).forEach(function (id) { if (!ada[id]) delete P[id]; });   // yang sudah dikerjakan orang lain tidak ikut terkirim
    return true;
  }).catch(function (e) {
    if (spMuatBasi_("pd_" + s, urut)) return false;
    D.jalan = false; D.galat = spPesanGalat_(e, "Daftar ini");
    return true;
  }).then(function (kini) { if (kini) pdSegarkan_(); });   // sesudah .catch: cacat tampilan tidak boleh dilaporkan sebagai "gagal dimuat"
}
function pdMuatKerja_(paksa, umurMs) { pdUnik_(pdJenis_().map(function (j) { return j.sumber; })).forEach(function (s) { pdMuatSumber_(s, paksa, umurMs); }); }

/* ---------- bagian siapa yang tampil ---------- */

function pdBagianSaya_() {
  if (window.SP_BAGIAN_SEMUA !== false) return [];
  return pdUnik_((window.SP_BAGIAN || []).map(function (b) { return PD_BAGIAN_STAF[pdT_(b).toLowerCase()]; }));
}
function pdKunciBagian_() { return "pd_bagian|" + (window.SP_BAGIAN_SEMUA !== false ? "semua" : (window.SP_BAGIAN || []).join(",")); }
/** "" = semua bagian, "saya" = bagian sendiri yang lebih dari satu, selain itu satu nama. Pilihan orangnya diingat di perangkatnya. */
function pdBagianPilih_() {
  if (PD_S.bagian !== null) return PD_S.bagian;
  const saya = pdBagianSaya_(); let v = null;
  try { v = localStorage.getItem(pdKunciBagian_()); } catch (e) { /* mode privat: pakai bawaan */ }
  const sah = v === "" || (v === "saya" && saya.length > 1) || (PD_BAGIAN.indexOf(v) !== -1 && (v !== "Order" || pdBisaOrder_()));
  return (PD_S.bagian = sah ? v : saya.length > 1 ? "saya" : saya[0] || "");
}
function pdBagianNama_(v) { return v === "saya" ? "Bagian saya" : v || "Semua bagian"; }
function pdJenis_(v) {
  const b = v === undefined ? pdBagianPilih_() : v, saya = b === "saya" ? pdBagianSaya_() : null;
  return PD_KERJA.filter(function (j) { return (j.bag !== "Order" || pdBisaOrder_()) && (!b || (saya ? saya.indexOf(j.bag) !== -1 : j.bag === b)); });
}

/* ---------- baris yang tampil ---------- */

function pdBarisJ_(j) { return pdData_(j.sumber).baris.filter(function (x) { return !x.kerja || x.kerja === j.k; }); }   // satu sumber bisa berisi dua jenis pekerjaan
function pdTampil_(x) { const r = pdRupa_(x); return pdCocok_(PD_S.cari.pdkerja, [r.nama, r.gaya, x.po, r.klien, x.line, x.warna]); }
/** Paling lama menunggu di atas, lalu per order dan line supaya bundel satu serahan berdampingan. */
function pdUrut_(a, b) {
  const h = function (x) { return x.hari === null ? -1e9 : x.hari; };
  return h(b) - h(a) || a.po.localeCompare(b.po) || a.line.localeCompare(b.line) || a.warna.localeCompare(b.warna);
}
function pdInfoJenis_() {
  return pdJenis_().map(function (j) {
    const D = pdData_(j.sumber);
    return { j: j, D: D, st: D.jam ? "siap" : D.galat ? "galat" : "memuat", a: pdBarisJ_(j).filter(pdTampil_).sort(pdUrut_) };
  });
}
function pdPilihan_(k) { const P = PD_S.pilih[k] || {}; return pdData_(k).baris.filter(function (x) { return P[x.id]; }); }

/* ---------- potongan tampilan bersama ---------- */

function pdTombol_(teks, aksi, v, kls) { return '<button class="pd-btn' + (kls ? " " + kls : "") + '" data-pd="' + aksi + '" data-v="' + pdE_(v) + '" type="button">' + teks + '</button>'; }
function pdKosong_(judul, teks, tombol) { return '<div class="pd-ksg"><b>' + judul + '</b>' + teks + (tombol ? '<div>' + tombol + '</div>' : '') + '</div>'; }
function pdGrup_(judul, ket, isi, kls) { return isi ? '<div class="pd-gr"><div class="pd-g' + (kls ? " " + kls : "") + '"><b>' + judul + '</b><span>' + ket + '</span></div>' + isi + '</div>' : ""; }
function pdTombolCatat_() { return pdCatatBoleh_().length ? '<button class="pd-catat" data-pd="catat" type="button">' + pdIkon_("tambah", 16) + 'Catat</button>' : ""; }
function pdCatatBoleh_() {
  return PD_CATAT.map(function (g) { return [g[0], g[1].filter(function (x) { return pdBoleh_(x[0]); })]; }).filter(function (g) { return g[1].length; });
}
function pdUlangHtml_(teks, aksi, v) { return '<div class="pd-galat"><span>' + pdE_(teks) + '</span>' + pdTombol_("Coba lagi", aksi, v, "pd-kc") + '</div>'; }

/* ============================================================
 * TAB PEKERJAAN
 * ============================================================ */

function pdKetJenis_(x) {
  const a = x.a, t = Math.max.apply(null, a.map(function (y) { return y.hari === null ? 0 : y.hari; }));
  if (x.j.k === "potongulang" && a.length === 1) return pdN_(a[0].pcs) + " pcs, " + pdE_(pdRupa_(a[0]).nama);
  if (x.j.k === "potong" && t <= 0) return pdN_(pdJml_(a)) + " pcs sudah digelar";
  return pdN_(pdJml_(a)) + (x.j.k === "potong" ? " pcs sudah digelar, " : " pcs, ") + (t > 0 ? '<span class="' + (t >= 5 ? "pd-mrh" : "") + '">terlama ' + t + ' hari</span>' : "masuk hari ini");
}
/** Satu jenis pekerjaan di daftar: sedang dimuat, gagal dimuat, atau berisi. `pilih` = terbuka (HP) / terpilih (laptop); statis = selalu terbuka. */
function pdBarisJenis_(x, L, pilih, statis) {
  const j = x.j, nama = '<span class="pd-jn">' + j.n + '</span>';
  if (x.st === "memuat") return '<div class="pd-j pd-tunggu"><b>&#183;&#183;&#183;</b><span>' + nama + '<span class="pd-jk">memuat</span></span></div>';
  if (x.st === "galat") return '<div class="pd-j pd-gagal"><b>!</b><span>' + nama + '<span class="pd-jk">' + pdE_(x.D.galat) + '</span></span>' + pdTombol_("Coba lagi", "ulang", j.sumber, "pd-kc") + '</div>';
  const isi = '<b class="pd-num">' + x.a.length + '</b><span>' + nama + '<span class="pd-jk">' + pdKetJenis_(x) + '</span></span>';
  if (statis) return '<div class="pd-j">' + isi + '</div>';
  return '<button class="pd-j' + (pilih && L ? " pd-pilih" : "") + '" ' + (L ? "aria-pressed" : "aria-expanded") + '="' + !!pilih + '" data-pd="jenis" data-v="' + j.k + '" type="button">' + isi + pdIkon_(L ? "kanan" : "bawah") + '</button>';
}
/** Di atas daftar satu jenis: data yang gagal diperbarui, order yang gagal dihitung, dan hak yang hanya melihat. */
function pdCatatanJenis_(x) {
  let h = "";
  if (x.D.galat) h += pdUlangHtml_("Belum bisa diperbarui. Ini data jam " + pdJam_(x.D.jam) + ".", "ulang", x.j.sumber);
  if (x.D.catatan && !x.j.jarang) h += '<p class="pd-cttn">' + pdE_(x.D.catatan) + '</p>';
  if (!pdBoleh_(x.j.tab)) h += '<p class="pd-cttn">' + pdIkon_("kunci", 14) + ' Hanya bisa dilihat. Diisi bagian ' + x.j.bag + '.</p>';
  return h;
}
function pdBatas_(x, L) { return PD_S.semua[x.j.k] ? x.a.length : x.j.sumber === "ajuan" && !L ? 4 : L ? 40 : 12; }
function pdLagi_(x, L) { const n = x.a.length - pdBatas_(x, L); return n > 0 ? '<button class="pd-lagi" data-pd="semua" data-v="' + x.j.k + '" type="button">Lihat ' + n + ' lagi</button>' : ""; }
function pdKotak_(k, x) { return '<input type="checkbox" data-pd-cek="' + k + '" data-id="' + pdE_(x.id) + '" aria-label="Pilih ' + pdE_(pdSebut_(x)) + '"' + ((PD_S.pilih[k] || {})[x.id] ? " checked" : "") + '>'; }
function pdKotakSemua_(k, a) { const P = PD_S.pilih[k] || {}; return '<input type="checkbox" data-pd-semua="' + k + '" aria-label="Pilih semua yang tampil"' + (a.length && a.every(function (x) { return P[x.id]; }) ? " checked" : "") + '>'; }
/** Potongan yang datang dari line lain, bukan dari gudang potong (gs pindah-line.js): dari siapa, dan apa yang sudah dijahit di sana. "" = pembagian biasa. */
function pdPindahan_(x) { const a = x.asli || {}, s = pdT_(a.sudahDikerjakan); return pdT_(a.asalPindah) ? '<b>Pindahan dari ' + pdE_(a.asalPindah) + '</b>' + (s ? ', sudah dijahit ' + pdE_(s) : "") : ""; }
function pdCatatanBaris_(x) { const c = pdT_(x.asli && x.asli.catatan), p = pdPindahan_(x); return (p ? '<span class="pd-kt pd-bl pd-pin">' + p + '</span>' : "") + (c ? '<span class="pd-sz">Catatan: ' + pdE_(c) + '</span>' : ""); }

/** HP: satu bundel. `kotak` kosong = hanya bisa dilihat. */
function pdBarisCek_(x, kotak, satuPO) {
  const r = pdRupa_(x), su = kotak.indexOf(" checked") !== -1;
  return '<' + (kotak ? "label" : "div") + ' class="pd-cek' + (kotak ? "" : " pd-lihat") + (su ? " pd-su" : "") + '">' + kotak + '<span>' +
    (satuPO ? '<span class="pd-nm">' + pdE_(x.warna || r.nama) + '</span><span class="pd-kt pd-bl">' + pdE_(x.line) + '</span>'
      : '<span class="pd-nm">' + pdE_(r.nama) + '</span> <span class="pd-kt">' + pdE_([r.gaya, x.warna].filter(Boolean).join(", ")) + '</span><span class="pd-kt pd-bl">' + pdE_(x.po) + (x.line ? ' &#183; ' + pdE_(x.line) : '') + '</span>') +
    '<span class="pd-sz pd-num">' + pdSize_(x.size) + '</span>' + pdCatatanBaris_(x) + '</span>' +
    '<span class="pd-pc pd-num">' + pdN_(x.pcs) + ' <small>pcs</small><span>' + pdKapan_(x) + '</span></span></' + (kotak ? "label" : "div") + '>';
}
/** Di ujung daftar hasil potong: order yang dipotong tanpa dicatat di Cutting per roll tidak pernah muncul di daftar itu. */
function pdTanpaGelaran_(j) { return j.k === "potong" && j.buka && pdBoleh_(j.tab) ? '<button class="pd-lagi" data-pd="catatKe" data-v="cutting" type="button">Order yang belum ada gelarannya</button>' : ""; }
function pdTujuan_(j, x) { return j.buka && PD_AKSI[j.buka] ? [j.buka, x.id] : ["ke", j.tab + "|" + x.po]; }
/** HP: satu baris yang dibuka formnya (QC Finishing, Packing). */
function pdBarisBuka_(j, x) {
  const r = pdRupa_(x), t = pdTujuan_(j, x);
  return '<button class="pd-r" data-pd="' + t[0] + '" data-v="' + pdE_(t[1]) + '" type="button"><span class="pd-nm">' + pdE_(r.nama) + '<i>' + pdE_(r.gaya) + '</i></span><span class="pd-pc1 pd-num">' + pdN_(x.pcs) +
    ' <small>pcs</small></span>' + pdIkon_("kanan") + '<span class="pd-kt">' + (j.k === "draf" ? [x.warna, x.po] : [x.po, x.warna]).map(pdE_).join(" &#183; ") + '</span><span class="pd-s">' + pdKapan_(x) + '</span></button>';
}
/** HP: satu pengajuan, dibuka di tempat. */
function pdBarisAjuan_(j, x) {
  const b = PD_S.rinci === x.id, g = x.asli, lamp = pdT_(g.urlFileLainnya).split(";").filter(function (s) { return s.trim(); }).length;
  const dl = [["Warna", pdE_(x.warna) || "belum diisi"], ["Target kirim", pdE_(g.targetTanggalKirim) || '<span class="pd-kun">belum diisi</span>'],
    ["Diajukan", [pdTgl_(x.tgl), pdE_(g.diajukanOleh)].filter(Boolean).join(", ") || "-"], ["Lampiran", lamp ? lamp + " berkas" : "tidak ada"]];
  return '<button class="pd-r' + (b ? " pd-buka" : "") + '" aria-expanded="' + b + '" data-pd="rinci" data-v="' + pdE_(x.id) + '" type="button"><span class="pd-nm">' + pdE_(x.nama) + '<i>' + pdE_(x.gaya) + '</i></span><span class="pd-pc1 pd-num">' +
    pdN_(x.pcs) + ' <small>pcs</small></span>' + pdIkon_("bawah") + '<span class="pd-kt">' + pdE_(x.klien) + '</span><span class="pd-s">' + pdKapan_(x) + '</span></button>' +
    (b ? '<div class="pd-rinci"><div class="pd-aksi">' + pdTombol_(j.k === "baru" ? "Cek klien baru" : "Buka untuk proofing", "proof", x.id, "pd-ut") + pdCetakHtml_(x.id) + '</div><dl class="pd-dl">' +
      dl.map(function (y) { return '<div><dt>' + y[0] + '</dt><dd>' + y[1] + '</dd></div>'; }).join("") + '</dl></div>' : "");
}
function pdCetakHtml_(id) {
  const u = encodeURIComponent(id);
  return '<a class="pd-btn" href="/p/cetak.html?jenis=konfirmasiorder&amp;id=' + u + '" target="_blank" rel="noopener">Cetak konfirmasi</a><a class="pd-btn" href="/p/cetak.html?jenis=spk&amp;id=' + u + '" target="_blank" rel="noopener">Cetak SPK</a>';
}

/** HP: isi satu jenis pekerjaan. */
function pdIsiJenis_(x) {
  const j = x.j, a = x.a.slice(0, pdBatas_(x, false)), boleh = pdBoleh_(j.tab);
  let h = pdCatatanJenis_(x);
  if (j.sumber === "ajuan") h += a.map(function (y) { return pdBarisAjuan_(j, y); }).join("");
  else if (!j.massal) h += a.map(function (y) { return pdBarisBuka_(j, y); }).join("");
  else {
    if (boleh && a.length > 1) h += '<label class="pd-cek pd-sm">' + pdKotakSemua_(j.k, a) + '<span>Pilih semua yang tampil</span><span class="pd-pc pd-num">' + pdN_(pdJml_(a)) + ' <small>pcs</small></span></label>';
    h += a.map(function (y) { return pdBarisCek_(y, boleh ? pdKotak_(j.k, y) : ""); }).join("");
  }
  return h + pdLagi_(x, false) + pdTanpaGelaran_(j) + (j.massal && boleh ? '<div class="pd-bilah" data-pd-bilah="' + j.k + '">' + pdBilah_(j) + '</div>' : "");
}
/** Laptop: tabel satu jenis pekerjaan. */
function pdTabelJenis_(x) {
  const j = x.j, a = x.a.slice(0, pdBatas_(x, true)), boleh = pdBoleh_(j.tab), cek = j.massal && boleh, th = function (t, kls) { return '<th' + (kls ? ' class="' + kls + '"' : "") + '>' + t + '</th>'; };
  const tanpaLine = j.sumber === "packing" || j.sumber === "potong";
  let kepala, baris;
  if (j.sumber === "ajuan") {
    kepala = th("Artikel", "pd-w-ord") + th("Klien") + th("Jumlah", "pd-w-jml pd-ka") + th("Diajukan", "pd-w-tgl") + th('<span class="pd-sr">Aksi</span>', "pd-w-dua");
    baris = a.map(function (y) {
      return '<tr><td><b>' + pdE_(y.nama) + '</b><small>' + pdE_([y.gaya, y.warna].filter(Boolean).join(", ")) + '</small></td><td>' + pdE_(y.klien) + '</td><td class="pd-ka pd-num"><b>' + pdN_(y.pcs) + '</b></td><td>' + pdKapan_(y) +
        '</td><td class="pd-ka">' + pdTombol_("Cetak", "cetak", y.id, "pd-kc") + pdTombol_(j.satu, "proof", y.id, "pd-kc pd-ut") + '</td></tr>';
    });
  } else {
    kepala = (cek ? th(pdKotakSemua_(j.k, a), "pd-w-cek") : "") + th("Order", "pd-w-ord") + (tanpaLine ? "" : th("Line", "pd-w-line")) + th(j.k === "draf" ? "Isi" : "Warna") + th("Jumlah", "pd-w-jml pd-ka") + th("Sejak", "pd-w-tgl") + (j.satu ? th('<span class="pd-sr">Aksi</span>', "pd-w-aksi") : "");
    baris = a.map(function (y) {
      const r = pdRupa_(y), size = pdSize_(y.size), su = cek && (PD_S.pilih[j.k] || {})[y.id], t = pdTujuan_(j, y);
      return '<tr' + (su ? ' class="pd-su"' : "") + '>' + (cek ? '<td>' + pdKotak_(j.k, y) + '</td>' : "") + '<td><b>' + pdE_(r.nama) + '</b>' + (r.gaya ? ' <span class="pd-lun">' + pdE_(r.gaya) + '</span>' : "") + '<small>' + pdE_([y.po, r.klien].filter(Boolean).join(" · ")) + '</small></td>' +
        (tanpaLine ? "" : '<td>' + pdE_(y.line) + '</td>') + '<td>' + pdE_(y.warna) + (size ? '<small class="pd-num">' + size + '</small>' : "") + (pdPindahan_(y) ? '<small class="pd-pin">' + pdPindahan_(y) + '</small>' : "") + (pdT_(y.asli.catatan) ? '<small>Catatan: ' + pdE_(y.asli.catatan) + '</small>' : "") + '</td><td class="pd-ka pd-num"><b>' + pdN_(y.pcs) + '</b></td><td>' + pdKapan_(y) + '</td>' +
        (j.satu ? '<td class="pd-ka">' + pdTombol_(boleh ? j.satu : "Lihat", t[0], t[1], "pd-kc" + (boleh ? " pd-ut" : "")) + '</td>' : "") + '</tr>';
    });
  }
  return pdCatatanJenis_(x) + '<table class="pd-tabel"><thead><tr>' + kepala + '</tr></thead><tbody>' + baris.join("") + '</tbody></table>' + pdLagi_(x, true) + pdTanpaGelaran_(j) + (cek ? '<div class="pd-bilah" data-pd-bilah="' + j.k + '">' + pdBilah_(j) + '</div>' : "");
}
/** Bilah di bawah daftar selama ada yang dicentang. Yang tercentang tapi tidak tampil (tersaring pencarian) disebut, karena ikut terkirim. */
function pdBilah_(j) {
  const p = pdPilihan_(j.k), luar = p.filter(function (x) { return !pdTampil_(x); }).length;
  if (!p.length) return "";
  return '<div><b class="pd-num">' + pdN_(pdJml_(p)) + ' pcs</b><span>' + p.length + ' dipilih' + (luar ? ", " + luar + " di luar pencarian" : "") + '</span></div><div class="pd-bk">' +
    (p.length === 1 && j.k !== "siapkan" ? pdTombol_("Ada selisih", "selisih", j.k) : "") + pdTombol_(j.massal, "terima", j.k, "pd-ut") + '</div>';
}

function pdGambarKerja_() {
  const el = pdPanelEl_("pdkerja"); if (!el || !PD_S.siap) return;
  const L = pdLebar_(), q = pdT_(PD_S.cari.pdkerja), semua = pdInfoJenis_(), beres = semua.every(function (x) { return x.st === "siap"; });
  const tampil = semua.filter(function (x) { return x.a.length || (x.st !== "siap" && !x.j.jarang); }), n = tampil.reduce(function (t, x) { return t + x.a.length; }, 0);
  if (!tampil.length) {
    const b = pdBagianPilih_(), lain = b ? pdTombol_("Lihat semua bagian", "pilihBagian", "") : "";
    pdTulis_(el, '<div class="pd-kartu">' + (q ? pdKosong_("Tidak ada yang cocok", "Coba nomor PO, nama artikel, atau nama line.", pdTombol_("Hapus pencarian", "hapusCari", "pdkerja") + lain)
      : pdKosong_("Tidak ada yang menunggu", b ? (b === "saya" ? "Bagianmu sedang kosong." : "Bagian " + b + " sedang kosong.") : "Semua pekerjaan sudah dibereskan.", (L ? "" : pdTombolCatat_()) + lain)) + '</div>');
    pdTandaiBilah_(); return;
  }
  const judul = !beres ? "Pekerjaan yang menunggu" : n + (q ? " yang cocok" : " pekerjaan menunggu");
  if (!L) {
    const statis = !!q || semua.length === 1 || (beres && tampil.length === 1);
    pdTulis_(el, '<div class="pd-kartu pd-lg"><div class="pd-kj pd-ctt"><h2>' + judul + '</h2>' + pdTombolCatat_() + '</div>' + tampil.map(function (x) {
      const b = x.st === "siap" && (statis || PD_S.buka === x.j.k);
      return pdBarisJenis_(x, false, b, statis) + (b ? '<div class="pd-isi-j">' + pdIsiJenis_(x) + '</div>' : "");
    }).join("") + '</div>');
  } else {
    let x = tampil.filter(function (y) { return y.st === "siap" && y.j.k === PD_S.buka; })[0];
    for (let i = 0; !x && i < tampil.length && tampil[i].st !== "memuat"; i++) if (tampil[i].st === "siap") x = tampil[i];   // yang teratas, sesudah semua di atasnya pasti: bukan siapa yang tiba duluan
    if (x) PD_S.buka = x.j.k;   // ditahan: data segar tidak menggeser tabel yang sedang dibaca
    pdTulis_(el, '<div class="pd-dk"><div class="pd-kartu"><div class="pd-kj"><h2>' + judul + '</h2><span>' + pdBagianNama_(pdBagianPilih_()) + '</span></div>' +
      tampil.map(function (y) { return pdBarisJenis_(y, true, x && y.j.k === x.j.k); }).join("") + '</div><div class="pd-kartu pd-lg">' +
      (x ? '<div class="pd-kj"><h2>' + x.j.n + '</h2><span>' + x.a.length + (x.j.sumber === "ajuan" ? " pengajuan, " : " baris, ") + pdN_(pdJml_(x.a)) + ' pcs</span></div>' + pdTabelJenis_(x) : spMuatHtml_("Memuat pekerjaan...")) + '</div></div>');
  }
  pdTandaiBilah_();
}
/** Tombol "ke atas" milik halaman menutupi bilah pilih di HP: selama bilahnya berisi, tombol itu disembunyikan (CSS body.pd-ada-bilah). */
function pdTandaiBilah_() {
  document.body.classList.toggle("pd-ada-bilah", window.SP_TAB === "pdkerja" && Array.from(document.querySelectorAll("#sp-panel-pdkerja .pd-bilah")).some(function (b) { return b.innerHTML !== ""; }));
}
/** Centang: yang diganti hanya bilah, kotak "pilih semua", dan warna barisnya. Daftarnya tidak digambar ulang di bawah jari orang. */
function pdSegarkanPilih_(k) {
  const P = PD_S.pilih[k] || {}, kotak = Array.from(document.querySelectorAll('#sp-panel-pdkerja [data-pd-cek="' + k + '"]'));
  kotak.forEach(function (c) { const y = !!P[c.getAttribute("data-id")], b = c.closest(".pd-cek, tr"); c.checked = y; if (b) b.classList.toggle("pd-su", y); });
  const s = document.querySelector('#sp-panel-pdkerja [data-pd-semua="' + k + '"]');
  if (s) s.checked = kotak.length > 0 && kotak.every(function (c) { return c.checked; });
  const w = document.querySelector('#sp-panel-pdkerja [data-pd-bilah="' + k + '"]');
  if (w) w.innerHTML = pdBilah_(pdJ_(k));
  pdTandaiBilah_();
}
function pdCentang_(el) {
  const k = el.getAttribute("data-pd-cek"), P = PD_S.pilih[k] = PD_S.pilih[k] || {}, id = el.getAttribute("data-id");
  if (el.checked) P[id] = true; else delete P[id];
  pdSegarkanPilih_(k);
}
function pdCentangSemua_(el) {
  const k = el.getAttribute("data-pd-semua"), P = PD_S.pilih[k] = PD_S.pilih[k] || {};
  document.querySelectorAll('#sp-panel-pdkerja [data-pd-cek="' + k + '"]').forEach(function (c) { const id = c.getAttribute("data-id"); if (el.checked) P[id] = true; else delete P[id]; });
  pdSegarkanPilih_(k);
}

/* ---------- menerima, menandai, mencatat selisih ---------- */

/** Baris yang sudah selesai dikeluarkan seketika; daftar segarnya menyusul dari server. */
function pdBuang_(s, ids) {
  const D = pdData_(s), P = PD_S.pilih[s] || {}, h = {};
  ids.forEach(function (id) { h[id] = true; delete P[id]; });
  D.baris = D.baris.filter(function (x) { return !h[x.id]; });
}
/** Dipanggil spSesudahTulis_ (simpro-spk.js) sesudah form mana pun menyimpan. */
function pdBasi_() {
  Object.keys(PD_D).forEach(function (s) { PD_D[s].basi = true; });
  Object.keys(PD_O).forEach(function (po) { PD_O[po].jam = 0; });
  if (typeof hbBasi_ === "function") hbBasi_();
}
/** Sesudah menyimpan: antrean itu dan turunannya dibaca ulang, rincian order dianggap basi. */
function pdSesudah_(sumber) {
  Object.keys(PD_O).forEach(function (po) { PD_O[po].jam = 0; });
  if (typeof hbBasi_ === "function") hbBasi_();
  const tampak = pdJenis_().map(function (j) { return j.sumber; });
  sumber.forEach(function (s) { if (tampak.indexOf(s) !== -1) pdMuatSumber_(s, true); else pdData_(s).basi = true; });
  if (window.SP_TAB === "pdorder" && PD_S.order) pdMuatPO_(PD_S.order);
  pdSegarkan_();
}
const PD_TURUNAN = { bagi: ["bagi", "siapkan", "tline"], siapkan: ["siapkan", "tline"], tline: ["tline", "siapkan", "bagi"], tfin: ["tfin", "periksa"], setor: ["tfin"] };
function pdHanyaLihat_(j) { if (pdBoleh_(j.tab)) return false; pdKabarTetap_("Tidak bisa disimpan", "Pekerjaan ini diisi bagian " + j.bag + ". Kamu bisa melihat angkanya, tapi tidak mengisinya."); return true; }
const PD_PUTUS = "Jawaban server tidak sampai, jadi belum pasti tersimpan. Daftar di belakang sedang dimuat ulang: yang sudah hilang dari daftar berarti sudah tersimpan.";

function pdTerima_(k) {
  const j = pdJ_(k), p = pdPilihan_(k), pcs = pdN_(pdJml_(p)) + " pcs";
  if (!p.length || pdHanyaLihat_(j) || !pdSesi_()) return;
  const ids = p.map(function (x) { return x.id; }), diLuar = function (t) { if (t) pdKabarTetap_("Belum tersimpan", t); };
  if (k === "siapkan") {
    rjdKartu_({ id: "pd-siapkan", judul: "Tandai " + p.length + " baris sudah disiapkan", siapa: "<b>" + pcs + "</b>", ket: "Namamu dan waktunya tercatat. Ini catatan penyiapan: kepala line tetap perlu konfirmasi terima seperti biasa.",
      tombol: "Tandai sudah disiapkan", utama: true, diLuar: diLuar, kirim: function () {
        return pdKirim_("tandaiDisiapkan", { idDistribusi: ids }).then(function (r) {
          if (!r.h) { if (r.putus) pdMuatSumber_(k, true); return r.putus ? PD_PUTUS : r.teks; }
          const lewat = (r.h.dilewati || []).map(function (t) {
            const x = p.filter(function (y) { return String(t).indexOf(y.id + " (") === 0; })[0];
            return x ? { n: pdSebut_(x), k: String(t).slice(x.id.length + 2, -1) } : { n: String(t), k: "" };
          });
          pdBuang_(k, ids); pdSesudah_(PD_TURUNAN[k]);
          if (lewat.length) setTimeout(function () { pdKabarTetap_(r.h.ditandai + " baris ditandai disiapkan", lewat.length + " dilewati:", lewat); }, 0);
          else pdKabar_(r.h.ditandai + " baris ditandai disiapkan, " + pcs + ".");
          return true;
        });
      } });
    return;
  }
  rjdKartu_({ id: "pd-terima", judul: "Terima " + p.length + " bundel", siapa: "<b>" + pcs + "</b>, sesuai angka yang tercatat",
    ket: "Pastikan semuanya <b>sudah dihitung</b>. Yang jumlahnya berbeda jangan ikut dicentang, catat lewat Ada selisih.",
    isian: [{ nama: "nama", label: "Nama yang menerima", maks: 80, awal: PD_S.nama }], tombol: "Terima sesuai", utama: true, diLuar: diLuar,
    kirim: function (n) { PD_S.nama = pdT_(n.nama); return pdKirimTerima_(k, p, PD_S.nama); } });
}
/** Terima banyak bundel sekaligus -> true, atau teks sebabnya. Yang gagal tetap tercentang dan disebut satu per satu. */
function pdKirimTerima_(k, p, nama) {
  const ids = p.map(function (x) { return x.id; });
  return pdKirim_(k === "tfin" ? "konfirmasiTerimaSetoranMassal" : "konfirmasiTerimaMassal", { ids: ids, diterimaOleh: nama }).then(function (r) {
    if (!r.h) { if (r.putus) pdMuatSumber_(k, true); return r.putus ? PD_PUTUS : r.teks; }
    const ok = (r.h.berhasil || []).map(String), gagal = r.h.gagal || [], pcs = pdJml_(p.filter(function (x) { return ok.indexOf(x.id) !== -1; }));
    pdBuang_(k, ok); spSesudahTulis_("konfirmasi"); pdSesudah_(PD_TURUNAN[k]);
    if (!gagal.length) pdKabar_(ok.length + " bundel diterima, " + pdN_(pcs) + " pcs.");
    else setTimeout(function () {
      pdKabarTetap_(ok.length + " bundel diterima, " + gagal.length + " gagal", "Yang gagal masih tercentang di daftar:", gagal.map(function (g) {
        const x = p.filter(function (y) { return y.id === pdT_(g.id); })[0];
        return { n: x ? pdSebut_(x) : pdT_(g.id), k: pdT_(g.error) };
      }));
    }, 0);
    return true;
  });
}

/* ============================================================
 * TAB ORDER
 * ============================================================ */

function pdTahapKe_(t) { const s = pdT_(t); for (let i = 0; i < PD_TAHAP.length; i++) if (PD_TAHAP[i][0] === s || PD_TAHAP[i][1] === s) return i; return -1; }
function pdGarisTahap_(p, telat) {
  const i = pdTahapKe_(p.tahap);
  return '<span class="pd-thp"><span>' + PD_TAHAP.map(function (t, k) { return '<i class="' + (k < i ? "pd-su" : k === i ? "pd-ki" + (telat ? " pd-la" : "") : "") + '"></i>'; }).join("") + '</span><span>' + (i === -1 ? "Belum mulai" : PD_TAHAP[i][1]) + '</span></span>';
}
/** "selesai" atau "dibatalkan" untuk order yang sudah tidak berjalan, "" untuk yang lain. Tanpa ini order lama terbaca "telat 40 hari". */
function pdAkhir_(po) {
  const ada = function (a) { return (a || []).some(function (p) { return pdT_(p.idPurchaseOrder) === pdT_(po); }); };
  return ada(window.SP_DAFTAR_PO) ? "" : ada(window.SP_DAFTAR_PO_SELESAI) ? "selesai" : ada(window.SP_DAFTAR_PO_BATAL) ? "dibatalkan" : "";
}
function pdBarisOrder_(p, aktif, aksi) {
  const n = pdNamaPO_(p), id = pdT_(p.idPurchaseOrder), akhir = aksi === "order" ? "" : pdAkhir_(id), t = akhir ? { t: akhir, w: "", h: null } : pdTarget_(p.deadlineIso), sr = aksi === "order" ? pdSaranTag_(p) : "";
  return '<button class="pd-r' + (aktif ? " pd-buka" : "") + '"' + (aktif ? ' aria-current="true"' : "") + ' data-pd="' + aksi + '" data-v="' + pdE_(id) + '" type="button"><span class="pd-nm">' + pdE_(n.nama) + '<i>' + pdE_(n.gaya) + '</i></span><span class="pd-pc1 pd-num">' + pdN_(p.jumlah) +
    ' <small>pcs</small></span>' + pdIkon_("kanan") + '<span class="pd-kt">' + pdE_(id) + ' &#183; ' + pdE_(p.namaKlien) + '</span>' + (sr ? '<span class="pd-s">' + sr + '</span>' : '<span class="pd-s ' + t.w + '">' + t.t + '</span>') + (aksi === "order" ? pdGarisTahap_(p, t.h !== null && t.h < 0) : "") + '</button>';
}
function pdCocokPO_(p, q) { return pdCocok_(q, [].concat(p.artikel || [], p.idPurchaseOrder, p.noSO, p.namaKlien).map(pdT_)); }
/** Paling mendesak di atas; tanpa deadline paling bawah. */
function pdUrutPO_(a, b) { return (a.deadlineIso || "9999").localeCompare(b.deadlineIso || "9999") || pdT_(a.idPurchaseOrder).localeCompare(pdT_(b.idPurchaseOrder)); }
const PD_KELOMPOK = [
  ["Lewat deadline", function (h) { return h !== null && h < 0; }, "pd-tl"], ["Dalam 7 hari", function (h) { return h !== null && h >= 0 && h <= 7; }, ""],
  ["Sesudah itu", function (h) { return h !== null && h > 7; }, ""], ["Tanpa deadline", function (h) { return h === null; }, ""]
];
function pdOrderTampil_() { return (window.SP_DAFTAR_PO || []).filter(function (p) { return pdCocokPO_(p, PD_S.cari.pdorder); }).sort(pdUrutPO_); }
function pdDaftarOrder_(a, kini) {
  const st = window.SP_PO_STATUS;
  let h = "";
  if (!(window.SP_DAFTAR_PO || []).length) {
    if (st === "galat") return pdUlangHtml_(pdT_(window.SP_PO_GALAT) || "Daftar order gagal dimuat.", "ulangPO", "");
    if (st !== "siap") return spMuatHtml_("Memuat daftar order...");
    return pdKosong_("Belum ada order berjalan", "Order baru muncul di sini sesudah pengajuannya disetujui.");
  }
  if (st === "galat") h += pdUlangHtml_("Daftar order belum bisa diperbarui.", "ulangPO", "");
  if (!a.length) return h + pdKosong_("Tidak ada yang cocok", "Coba nomor PO, nama artikel, atau klien.", pdTombol_("Hapus pencarian", "hapusCari", "pdorder") + pdTombolLain_());
  return h + PD_KELOMPOK.map(function (k) {
    const g = a.filter(function (p) { return k[1](spSisaHari_(p.deadlineIso)); });
    return pdGrup_(k[0], g.length + " order, " + pdN_(g.reduce(function (t, p) { return t + (Number(p.jumlah) || 0); }, 0)) + " pcs", g.map(function (p) { return pdBarisOrder_(p, pdT_(p.idPurchaseOrder) === kini, "order"); }).join(""), k[2]);
  }).join("");
}
/* NISAN 22 Des 2026: pdKakiOrder_ ("Lihat juga yang selesai dan dibatalkan", membuka menu lama) dihapus; yang selesai dan dibatalkan sekarang pilihan di
   atas daftar ini. */

/* ---------- pilihan daftar: Berjalan, Pengajuan, Selesai, Batal ---------- */

/**
 * 22 Des 2026, opsi A dari dua pratinjau (Femri: "Pakai yang pindah ke tab Order"). Orderan Masuk dan Order selesai dan batal jadi pilihan di atas daftar
 * tab Order. Kedua menu lamanya tetap di Semua menu sebagai jalan pintas ke pilihan ini (pdAlihDaftar_, dipanggil spSwitchTab). Tanpa berkas ini kedua
 * panel lama tampil seperti dulu: kodenya di simpro-spk.js dan simpro-global.js cadangan, bukan kode mati.
 *   Pengajuan   hanya untuk yang boleh proofing (spBisaOrderMasuk_). Angkanya = lencana menu (OM_PERLU_AKSI: Pending + klien baru). Isinya OM_DAFTAR yang
 *               sudah dimuat halaman ini untuk lencana; server mengirim SEMUA pengajuan sepanjang masa, terbaru di depan. Yang menunggu lebih dari 30 hari
 *               dilipat: terukur 22 Des 2026, 12 dari 13 yang menunggu sudah lebih dari dua bulan. Server tidak mengirim kapan pengajuan diproses, jadi
 *               "Sudah jadi order" urut menurut tanggal diajukan. Ketuk = lembar periksa (PD_AKSI.proof); yang sudah jadi order membuka ordernya.
 *   Selesai, Batal   dari daftar PO yang sama (spTerapkanDaftarPO_), dikelompokkan menurut bulan masuk. Daftar PO tidak punya tanggal selesai.
 * Edit order dan saran tutup PO (dulu hanya di daftar lama) ada di kepala satu order dan di baris Berjalan, untuk peran yang lolos spBolehEditOrder_.
 * Di laptop daftar kiri selalu kelompok order yang terbuka di kanan; di HP tombol "Semua order" kembali ke daftar asalnya.
 */
const PD_DAFTAR = [["berjalan", "Berjalan"], ["ajuan", "Pengajuan"], ["selesai", "Selesai"], ["batal", "Batal"]];
const PD_ALIH = { ordermasuk: "ajuan", orderan: "selesai" };
const PD_AJUAN_LAMA_HARI = 30, PD_AJUAN_RINGKAS = 4, PD_ARSIP_BATAS = 50;

function pdBolehDaftar_(v) {
  if (v === "ajuan") return typeof spBisaOrderMasuk_ === "function" && spBisaOrderMasuk_();
  return v === "berjalan" || ((v === "selesai" || v === "batal") && (typeof spTabBoleh_ !== "function" || spTabBoleh_("orderan")));
}
function pdDaftarKini_() { const v = PD_S.daftar || "berjalan"; return pdBolehDaftar_(v) ? v : "berjalan"; }
/** Kelompok tempat satu PO tinggal. */
function pdDaftarDari_(po) { return { selesai: "selesai", dibatalkan: "batal" }[pdAkhir_(po)] || "berjalan"; }
/** Dari spSwitchTab: dua menu lama membuka pilihannya di tab Order. false = bukan urusan berkas ini, atau peran belum tiba (pdMendarat_ memanggil lagi). */
function pdAlihDaftar_(tab) {
  const v = PD_ALIH[tab]; if (!v || !PD_S.siap || !pdBolehDaftar_(v)) return false;
  PD_S.daftar = v; PD_S.order = ""; if (typeof HB_S === "object") HB_S.sisi = "jalan";
  if (v === "ajuan") pdMuatSumber_("ajuan", false);
  if (window.SP_TAB !== "pdorder") spSwitchTab("pdorder"); else { pdAlat_(); pdGambarOrder_(); pdPutar_(); }
  return true;
}
/** Nama tab lama untuk yang sedang terbuka (kotak Cari: "Terakhir dibuka", dan tempat yang sudah terbuka tidak ditawarkan lagi). HP dengan satu order terbuka = order itu, bukan daftarnya. */
function pdTabKini_() {
  const t = typeof hbTabKini_ === "function" ? hbTabKini_() : window.SP_TAB;
  if (t !== "pdorder" || (PD_S.order && !pdLebar_())) return t;
  return { ajuan: "ordermasuk", selesai: "orderan", batal: "orderan" }[PD_S.daftar] || t;
}
function pdPilDaftar_(kini) {
  const n = { berjalan: window.SP_PO_STATUS === "siap" || (window.SP_DAFTAR_PO || []).length ? (window.SP_DAFTAR_PO || []).length : null, ajuan: typeof window.OM_PERLU_AKSI === "number" ? window.OM_PERLU_AKSI : null };
  return '<div aria-label="Daftar order" class="pd-dpil" role="group">' + PD_DAFTAR.filter(function (x) { return pdBolehDaftar_(x[0]); }).map(function (x) {
    return '<button aria-pressed="' + (kini === x[0]) + '" data-pd="daftar" data-v="' + x[0] + '" type="button">' + x[1] + (n[x[0]] !== null && n[x[0]] !== undefined ? ' <span class="pd-num">' + n[x[0]] + '</span>' : "") + '</button>';
  }).join("") + '</div>';
}
function pdTampilDaftar_(v) { return v === "ajuan" ? pdAjuanTampil_() : v === "berjalan" ? pdOrderTampil_() : pdArsipTampil_(v); }
function pdDaftarPilihan_(v, a, kini) { return pdPilDaftar_(v) + (v === "ajuan" ? pdDaftarAjuan_(a) : v === "berjalan" ? pdDaftarOrder_(a, kini) : pdDaftarArsip_(v, a, kini)); }
/** Pencarian di Berjalan tidak menemukan apa-apa: yang cocok di Selesai atau Batal ditawarkan. */
function pdTombolLain_() {
  return [["selesai", "Selesai"], ["batal", "Batal"]].filter(function (x) { return pdBolehDaftar_(x[0]); }).map(function (x) {
    const n = pdArsipTampil_(x[0]).length; return n ? pdTombol_(n + " cocok di " + x[1], "daftar", x[0]) : "";
  }).join("");
}

/* Edit order dan saran tutup PO. Server tetap menolak peran lain (simpanEditPO); ini cerminannya. */
function pdBolehEdit_(akhir) { return akhir !== "dibatalkan" && typeof spBolehEditOrder_ === "function" && spBolehEditOrder_(); }
function pdSaranTag_(p) {
  if (!p || !pdBolehEdit_("")) return "";
  return p.saranJenis === "siap" ? '<span class="pd-tg pd-tg-ok">Siap ditutup</span>' : p.saranJenis === "putuskan" ? '<span class="pd-tg pd-tg-rv">Perlu keputusan</span>' : "";
}
function pdSaranHtml_(p, akhir) {
  if (akhir || !pdSaranTag_(p) || !pdT_(p.saranStatus)) return "";
  return '<p class="pd-saran' + (p.saranJenis === "siap" ? "" : " pd-saran-rv") + '">' + pdE_(pdT_(p.saranStatus).replace(" -- ", ": ").replace(/\d{4}-\d{2}-\d{2}/g, function (t) { return pdTgl_(t); })) + '. Ubah statusnya lewat Edit order.</p>';
}

/* ---------- Selesai, Batal ---------- */

function pdArsipTampil_(v) {
  return ((v === "batal" ? window.SP_DAFTAR_PO_BATAL : window.SP_DAFTAR_PO_SELESAI) || []).filter(function (p) { return pdCocokPO_(p, PD_S.cari.pdorder); }).sort(function (a, b) {
    return pdT_(b.tanggalPesananIso).localeCompare(pdT_(a.tanggalPesananIso)) || pdT_(b.idPurchaseOrder).localeCompare(pdT_(a.idPurchaseOrder));   // terbaru dulu, tanpa tanggal paling bawah
  });
}
function pdBulanMasuk_(k) {
  const m = /^(\d{4})-(\d{2})$/.exec(k); if (!m) return "Tanggal masuk tidak tercatat";
  return "Masuk " + ((window.RJD_BULAN_NAMA || [])[Number(m[2]) - 1] || PD_BULAN[Number(m[2]) - 1]) + " " + m[1];
}
function pdBarisArsip_(p, aktif) {
  const n = pdNamaPO_(p), id = pdT_(p.idPurchaseOrder), tgl = pdTgl_(p.tanggalPesananIso);
  return '<button class="pd-r' + (aktif ? " pd-buka" : "") + '"' + (aktif ? ' aria-current="true"' : "") + ' data-pd="order" data-v="' + pdE_(id) + '" type="button"><span class="pd-nm">' + pdE_(n.nama) + '<i>' + pdE_(n.gaya) + '</i></span><span class="pd-pc1 pd-num">' + pdN_(p.jumlah) +
    ' <small>pcs</small></span>' + pdIkon_("kanan") + '<span class="pd-kt">' + pdE_(id) + (p.namaKlien ? ' &#183; ' + pdE_(p.namaKlien) : "") + '</span><span class="pd-s">' + (tgl ? "masuk " + tgl : "") + '</span></button>';
}
function pdDaftarArsip_(v, a, kini) {
  const st = window.SP_PO_STATUS, semua = (v === "batal" ? window.SP_DAFTAR_PO_BATAL : window.SP_DAFTAR_PO_SELESAI) || [];
  if (!semua.length) {
    if (st === "galat") return pdUlangHtml_(pdT_(window.SP_PO_GALAT) || "Daftar order gagal dimuat.", "ulangPO", "");
    if (st !== "siap") return spMuatHtml_("Memuat daftar order...");
    return pdKosong_(v === "batal" ? "Belum ada order yang dibatalkan" : "Belum ada order selesai", "Order pindah ke sini sesudah statusnya diubah lewat Edit order.");
  }
  const h = st === "galat" ? pdUlangHtml_("Daftar order belum bisa diperbarui.", "ulangPO", "") : "";
  if (!a.length) return h + pdKosong_("Tidak ada yang cocok", "Coba nomor PO, nama artikel, atau klien.", pdTombol_("Hapus pencarian", "hapusCari", "pdorder"));
  const bulan = [];
  a.forEach(function (p) { const k = pdT_(p.tanggalPesananIso).slice(0, 7); let g = bulan[bulan.length - 1]; if (!g || g.k !== k) bulan.push(g = { k: k, a: [] }); g.a.push(p); });
  let n = 0;
  const semuaTampil = PD_S.lipat.arsip || !!pdT_(PD_S.cari.pdorder), tampil = bulan.filter(function (g) { const ya = semuaTampil || n < PD_ARSIP_BATAS; n += g.a.length; return ya; });   // bulan tidak pernah terpotong di tengah
  const sisa = a.length - tampil.reduce(function (t, g) { return t + g.a.length; }, 0);
  return h + tampil.map(function (g) {
    return pdGrup_(pdBulanMasuk_(g.k), g.a.length + " order, " + pdN_(g.a.reduce(function (t, p) { return t + (Number(p.jumlah) || 0); }, 0)) + " pcs",
      g.a.map(function (p) { return pdBarisArsip_(p, pdT_(p.idPurchaseOrder) === kini); }).join(""), "");
  }).join("") + (sisa ? '<button class="pd-lagi" data-pd="lipatDaftar" data-v="arsip" type="button">Tampilkan ' + pdN_(sisa) + ' order lebih lama</button>' : "");
}

/* ---------- Pengajuan ---------- */

function pdAjuanTampil_() {
  const q = PD_S.cari.pdorder;
  return (window.OM_DAFTAR || []).map(pdAjuanIsi_).filter(function (x) { return pdCocok_(q, [x.id, x.nama, x.gaya, x.klien, pdT_(x.asli.idPurchaseOrderHasil)]); });
}
function pdBarisAjuanDaftar_(x) {
  const g = x.asli, s = pdT_(g.status), po = pdT_(g.idPurchaseOrderHasil), tag = function (k, t) { return '<span class="pd-tg pd-tg-' + k + '">' + pdE_(t) + '</span>'; };
  let kt = x.klien + (x.warna.length ? " \u00b7 " + x.warna.length + " warna" : ""), kanan = pdE_(pdKapan_(x)), aksi = "proof", v = x.id;
  if (s === "Menunggu Verifikasi Klien Baru") kanan = tag("kb", "Klien baru");
  else if (s === "Revisi Diminta") kanan = tag("rv", "Revisi diminta");
  else if (s === "Disetujui") { kt = x.klien + (po ? " \u00b7 jadi " + po : ""); kanan = x.tgl ? "diajukan " + pdTgl_(x.tgl) : ""; if (po) { aksi = "ajuanPO"; v = po + "|" + x.id; } }
  else if (s === "Ditolak") { kt = pdT_(g.catatanAdmin) ? "Alasan: " + pdT_(g.catatanAdmin) : x.klien; kanan = tag("tl", "Ditolak"); }
  else if (s !== "Pending") kanan = tag("rv", s || "tanpa status");
  return '<button class="pd-r" data-pd="' + aksi + '" data-v="' + pdE_(v) + '" type="button"><span class="pd-nm">' + pdE_(x.nama) + '<i>' + pdE_(x.gaya) + '</i></span><span class="pd-pc1 pd-num">' + pdN_(x.pcs) +
    ' <small>pcs</small></span>' + pdIkon_("kanan") + '<span class="pd-kt">' + pdE_(kt) + '</span><span class="pd-s">' + kanan + '</span></button>';
}
function pdDaftarAjuan_(a) {
  const D = pdData_("ajuan");
  if (!Array.isArray(window.OM_DAFTAR)) return D.galat ? pdUlangHtml_(D.galat, "ulang", "ajuan") : spMuatHtml_("Memuat pengajuan...");
  let h = D.galat ? pdUlangHtml_("Daftar pengajuan belum bisa diperbarui.", "ulang", "ajuan") : "";
  if (!window.OM_DAFTAR.length) return h + pdKosong_("Belum ada pengajuan", "Pengajuan dari Portal Klien dan form order muncul di sini.");
  if (!a.length) return h + pdKosong_("Tidak ada yang cocok", "Coba nama artikel, klien, atau nomor order.", pdTombol_("Hapus pencarian", "hapusCari", "pdorder"));
  const cari = !!pdT_(PD_S.cari.pdorder), st = function (x) { return pdT_(x.asli.status); }, tunggu = function (x) { return st(x) === "Pending" || st(x) === "Menunggu Verifikasi Klien Baru"; };
  const lama = a.filter(function (x) { return tunggu(x) && x.hari !== null && x.hari > PD_AJUAN_LAMA_HARI; }), baru = a.filter(function (x) { return tunggu(x) && lama.indexOf(x) === -1; });
  const kel = function (s) { return a.filter(function (x) { return st(x) === s; }); }, revisi = kel("Revisi Diminta"), jadi = kel("Disetujui"), tolak = kel("Ditolak");
  const lain = a.filter(function (x) { return !tunggu(x) && ["Revisi Diminta", "Disetujui", "Ditolak"].indexOf(st(x)) === -1; });   // status yang tidak dikenal tetap tampil, tidak hilang diam-diam
  const pcs = function (b) { return pdN_(b.reduce(function (t, x) { return t + x.pcs; }, 0)) + " pcs"; }, baris = function (b) { return b.map(pdBarisAjuanDaftar_).join(""); };
  const ringkas = function (judul, b, k) {
    if (!b.length) return "";
    const buka = cari || PD_S.lipat[k] || b.length <= PD_AJUAN_RINGKAS + 1;
    return pdGrup_(judul, b.length + " pengajuan", baris(buka ? b : b.slice(0, PD_AJUAN_RINGKAS)) +
      (buka ? "" : '<button class="pd-lagi" data-pd="lipatDaftar" data-v="' + k + '" type="button">Tampilkan semua ' + b.length + '</button>'), "");
  };
  h += '<p class="pd-dket">Pengajuan klien yang belum jadi order. Ketuk satu untuk proofing; yang disetujui pindah ke Berjalan.</p>';
  h += baru.length ? pdGrup_("Perlu diproses", baru.length + " pengajuan, " + pcs(baru), baris(baru), "") : '<p class="pd-dket">Tidak ada pengajuan baru yang menunggu proofing.</p>';
  if (lama.length) {
    const buka = cari || PD_S.lipat.ajuanLama, tertua = lama.reduce(function (t, x) { return x.tgl && (!t || x.tgl < t) ? x.tgl : t; }, "");
    h += '<div class="pd-gr"><div class="pd-g pd-tl"><b>Lebih dari ' + PD_AJUAN_LAMA_HARI + ' hari</b><span>' + lama.length + ' pengajuan, ' + pcs(lama) + '</span></div><p class="pd-dket">Masih menunggu' +
      (tertua ? ' sejak ' + pdTgl_(tertua) : "") + '. Tolak yang sudah tidak jadi supaya tidak ikut terhitung.</p>' + (buka ? baris(lama) : "") +
      (cari ? "" : '<button class="pd-lagi" data-pd="lipatDaftar" data-v="ajuanLama" type="button">' + (buka ? "Sembunyikan pengajuan lama" : "Tampilkan " + lama.length + " pengajuan lama") + '</button>') + '</div>';
  }
  return h + (revisi.length ? pdGrup_("Menunggu revisi klien", revisi.length + " pengajuan", baris(revisi), "") : "") + ringkas("Sudah jadi order", jadi, "ajuanJadi") + ringkas("Ditolak", tolak, "ajuanTolak") +
    (lain.length ? pdGrup_("Status lain", lain.length + " pengajuan", baris(lain), "") : "");
}

/* ---------- satu order ---------- */

/** Empat rute per order (simpro-marker.js menambah yang kelima: getMarkerPO), sejalan; masing-masing mengisi langkahnya sendiri begitu tiba. */
const PD_RINCI = {
  rantai: ["getRantaiLinePO", function (po) { return { idPurchaseOrder: po }; }], kuantitas: ["getRantaiKuantitas", function (po) { return { idPurchaseOrder: po }; }],
  tahap: ["getProgresTahapPO", function (po) { return { idPurchaseOrder: po }; }], packing: ["getSiapPackingSemua", function (po) { return { payload: { idPurchaseOrder: po } }; }]
};
function pdBagianPO_(po, b) { const O = PD_O[po] = PD_O[po] || { jam: 0 }; return O[b] || (O[b] = { d: null, jalan: false, galat: "" }); }
function pdMuatPO_(po, umurMs, hanya) {
  if (!hanya && typeof hbMuatSisi_ === "function") hbMuatSisi_(po);   // Rincian, Kiriman, atau Laporan yang sedang terbuka; umur datanya sendiri
  const O = PD_O[po] = PD_O[po] || { jam: 0 };
  if (!hanya && O.jam && Date.now() - O.jam < (umurMs || PD_SEGAR_MS)) return;
  if (!hanya) O.jam = Date.now();
  (hanya ? [hanya] : Object.keys(PD_RINCI)).forEach(function (b) {
    const X = pdBagianPO_(po, b), urut = spMuatMulai_("pd_po_" + b + "_" + po);
    X.jalan = true; X.galat = "";
    pdBaca_(PD_RINCI[b][0], PD_RINCI[b][1](po)).then(function (d) {
      if (spMuatBasi_("pd_po_" + b + "_" + po, urut)) return false;
      X.d = d; X.jalan = X.basi = false; X.jam = Date.now(); return true;
    }).catch(function (e) {
      if (spMuatBasi_("pd_po_" + b + "_" + po, urut)) return false;
      X.jalan = false; X.galat = spPesanGalat_(e, "Data ini"); O.jam = 0; return true;
    }).then(function (kini) { if (kini) { if (window.SP_TAB === "pdorder" && PD_S.order === po) pdGambarOrder_(); else if (typeof mkTabGambar_ === "function") mkTabGambar_(window.SP_TAB); pdPutar_(); pdMlSegar_("po", po, b); } });
  });
  pdPutar_();
}
/** Order yang kebetulan tampil saat tabnya dibuka. Ditunda sekejap: dari kotak Cari, order yang dicari menggantikannya segera sesudah tabnya terbuka. */
function pdMuatTampil_(umurMs) { const po = PD_S.order; setTimeout(function () { if (PD_S.order === po) pdMuatPO_(po, umurMs); }, 200); }

function pdLangkah_(st, judul, ket, isi) {
  return '<div class="pd-lk ' + ({ su: "pd-lsu", ja: "pd-lja", be: "pd-lbe", mu: "pd-lbe" }[st]) + '"><i>' + (st === "su" ? pdIkon_("centang", 14, 3) : "") + '</i><h3>' + judul + '<span>' + ket + '</span></h3>' + (isi || "") + '</div>';
}
function pdKb_(n, k, tombol, bawah, kls) { return '<div class="pd-kb' + (kls ? " " + kls : "") + '"><div><div class="pd-kn">' + n + '</div>' + (k ? '<div class="pd-kk pd-num">' + k + '</div>' : "") + (bawah || "") + '</div>' + (tombol || "") + '</div>'; }
function pdKbTombol_(teks, aksi, v, tab, ut) { return pdBoleh_(tab) ? pdTombol_(teks, aksi, v, "pd-kc" + (ut ? " pd-ut" : "")) : ""; }
/** Langkah yang datanya belum tiba atau gagal; null = datanya ada. */
function pdTungguLangkah_(judul, X, po, b) {
  if (X.d) return null;
  return X.galat ? pdLangkah_("be", judul, "", pdUlangHtml_(X.galat, "ulangRinci", b + "|" + po)) : pdLangkah_("mu", judul, "memuat");
}
/**
 * Perjalanan satu order. Semua angka dari server apa adanya; yang janggal (lebih dari yang tercatat) DISEBUT, tidak dijepit ke nol.
 * "Selesai" hanya kalau angkanya memang habis: potongan terbagi semua, semua line nol, tidak ada yang menunggu diterima atau diperiksa.
 */
function pdJalan_(po) {
  const R = pdBagianPO_(po, "rantai"), K = pdBagianPO_(po, "kuantitas"), T = pdBagianPO_(po, "tahap"), W = pdBagianPO_(po, "packing"), h = [], num = function (x) { return Number(x) || 0; };
  const k = K.d || {}, t = (R.d && R.d.total) || {}, potong = num(k.qtyPotong), order = num(k.qtyOrder), keluar = num(t.keluar), ke = function (tab) { return tab + "|" + po; };
  const tahap = function (judul, kunci, tab, tombol, sesudah) {
    const tg = pdTungguLangkah_(judul, T, po, "tahap"); if (tg) return tg;
    const a = T.d.artikel || [], ada = a.filter(function (x) { return x[kunci] && x[kunci].ada; }).length, s = a.filter(function (x) { return x[kunci] && x[kunci].selesai; }).length;
    if (a.length && s === a.length) return pdLangkah_("su", judul, a.length > 1 ? s + " artikel selesai" : "selesai");
    if (sesudah) return pdLangkah_(ada ? "ja" : "be", judul, ada ? s + " dari " + a.length + " artikel selesai" : "tidak ada catatan");   // sudah dipotong: tidak ditagih lagi
    return pdLangkah_(ada ? "ja" : "be", judul, ada ? s + " dari " + a.length + " artikel selesai" : "belum ada catatan", K.d && (ada || kunci === "pola") ? pdKb_(ada ? "Lanjutkan" : "Belum dicatat", "", pdKbTombol_(tombol, "ke", ke(tab), tab)) : "");
  };
  const lanjut = potong > 0 || keluar > 0, pola = tahap("Pola dan marker", "pola", "pola", "Catat pola", lanjut), mk = typeof mkLangkah_ === "function" && !!PD_RINCI.marker;   // simpro-marker.js: daftar marker per barang
  const polaBeres = !!(T.d && (T.d.artikel || []).length && T.d.artikel.every(function (x) { return x.pola && x.pola.selesai; })), ulang = mk ? mkUlangHtml_(po, potong > 0) : "";
  h.push(mk ? mkLangkah_(po, lanjut, potong > 0 && potong >= order, polaBeres, pola) : pola, tahap("Sampel", "sampel", "sampel", "Catat sampel", lanjut));

  h.push(pdTungguLangkah_("Potong", K, po, "kuantitas") || (potong > 0
    ? pdLangkah_(potong >= order || (R.d && keluar >= potong) ? "su" : "ja", "Potong", '<b>' + pdN_(potong) + '</b> dari ' + pdN_(order) + ' pcs', potong < order && !(R.d && keluar >= potong) ? pdKb_(pdN_(order - potong) + " pcs belum dipotong", "", pdKbTombol_("Catat hasil potong", "ke", ke("cutting"), "cutting")) + ulang : ulang)
    : pdLangkah_("be", "Potong", keluar > 0 ? "tidak ada catatan potong" : "belum ada catatan potong", (keluar > 0 ? "" : pdKb_(pdN_(order) + " pcs dipesan", "", pdKbTombol_("Catat hasil potong", "ke", ke("cutting"), "cutting"))) + ulang)));

  // 17 Des 2026: yang diambil klien dikurangkan dan disebut sendiri. Sampai gs @532 server tidak mengirim angkanya, jadi potongan itu terbaca "belum dibagi ke line".
  const tahuKlien = !!(R.d && R.d.keluarKlien !== undefined), klien = tahuKlien ? num(R.d.keluarKlien) : 0, TJ = (R.d && R.d.tidakJadi) || [],
    sisa = potong - keluar - klien - TJ.reduce(function (n, x) { return n + num(x.jumlah); }, 0), ambil = (klien > 0 ? pdKb_(pdN_(klien) + " pcs diambil klien", "tidak lewat line") : "") + TJ.map(pdTjBaris_).join("");   // 22 Des 2026: potongan yang tidak bisa dijahit bukan "belum dibagi"
  h.push(pdTungguLangkah_("Bagi ke line", R, po, "rantai") || pdTungguLangkah_("Bagi ke line", K, po, "kuantitas") || (potong <= 0 && keluar <= 0 && klien <= 0 ? pdLangkah_("be", "Bagi ke line", "belum mulai")
    : pdLangkah_(sisa > 0 ? "ja" : "su", "Bagi ke line", '<b>' + pdN_(keluar) + '</b> dari ' + pdN_(potong) + ' pcs',
      (sisa > 0 ? pdKb_(pdN_(sisa) + " pcs belum dibagi ke line", tahuKlien ? "" : "termasuk yang keluar tanpa lewat line, kalau ada", pdKbTombol_("Bagi", "ke", ke("bagi"), "bagi"))
        : sisa < 0 ? pdKb_('<span class="pd-kun">' + pdN_(-sisa) + ' pcs lebih banyak ' + (klien > 0 ? "dibagi dan diambil" : TJ.length ? "dibagi dan tidak jadi" : "dibagi") + ' daripada dipotong</span>', "periksa catatan potong atau pembagiannya") : "") + ambil)));

  const line = ((R.d && R.d.daftar) || []).filter(function (x) { return num(x.keluar) > 0 || num(x.setor) > 0 || num(x.setorMenunggu) > 0; }), menunggu = num(t.setorMenunggu), setor = num(t.setor) + menunggu;
  const jahitBeres = line.length > 0 && line.every(function (x) { return num(x.diLine) <= 0; });
  const pin = typeof PI_ADA !== "undefined" && PI_ADA && R.d && Array.isArray(R.d.pindahan) ? R.d.pindahan : null;   // simpro-pindah-line.js; null = gs lama, atau berkasnya (juga simpro-bagi-line.js) gagal dimuat: tombolnya tidak ada
  h.push(pdTungguLangkah_("Jahit", R, po, "rantai") || (!line.length ? pdLangkah_("be", "Jahit", "belum mulai")
    : pdLangkah_(jahitBeres ? "su" : "ja", "Jahit", '<b>' + pdN_(setor) + '</b> dari ' + pdN_(keluar) + ' pcs disetor', line.map(function (x) {
      const d = num(x.diLine), nama = pdE_(x.namaLine || x.idLine), btl = num(x.dibetulkan) > 0 ? '<br><span class="pd-kun">' + pdN_(x.dibetulkan) + ' pcs sempat dibetulkan</span>' : "", p = pin ? piBaris_(po, x, pin) : { ket: "", bawah: "", tombol: "" }, setor_ = p.setor !== undefined ? p.setor : pdKbTombol_("Catat setoran", "setor", po + "|" + pdT_(x.idLine), "setor");   // p.setor: HP bagian PPIC, Setor ringkas di sebelah Pindah (piBaris_)
      return d < 0 ? pdKb_(nama, '<span class="pd-mrh">disetor ' + pdN_(-d) + ' pcs lebih banyak daripada yang dibagikan</span>' + btl + p.ket) : d === 0 ? pdKb_(nama, "selesai, " + pdN_(x.keluar) + " pcs" + btl + p.ket)
        : pdKb_(nama, "sisa " + pdN_(d) + " dari " + pdN_(x.keluar) + " pcs" + btl + p.ket, p.tombol ? '<div class="pi-ak">' + p.tombol + setor_ + '</div>' : setor_, p.bawah, p.kls);
    }).join("") + (pin && pin.length ? '<button class="pd-taut" data-pd="piDaftar" data-v="' + pdE_(po) + '" type="button">Pindahan yang tercatat' + pdIkon_("kanan", 16) + '</button><br>' : "") + (setor > 0 || num(t.kembali) > 0 ? '<button class="pd-taut" data-pd="tercatat" data-v="' + pdE_(po) + '" type="button">Setoran yang tercatat' + pdIkon_("kanan", 16) + '</button>' : ""))));

  const belum = num(t.belumQC), lolos = num(K.d ? k.qtySiapKirim : t.lolos), periksa = num(t.diperiksa), finBeres = jahitBeres && menunggu <= 0 && belum <= 0 && periksa > 0;
  const tahan = num(t.ditahan) > 0 && pdJ_("tahan").buka ? pdKb_(pdN_(t.ditahan) + " pcs masih dibetulkan", "", pdKbTombol_("Catat", "ke", ke("qc"), "qc")) : "";
  const cacat = [num(t.afkir) ? "afkir " + pdN_(t.afkir) : "", num(t.ditahan) && !tahan ? "ditahan " + pdN_(t.ditahan) : ""].filter(Boolean).join(", ");
  h.push(pdTungguLangkah_("Finishing dan QC", R, po, "rantai") || (setor <= 0 && periksa <= 0 ? pdLangkah_("be", "Finishing dan QC", "belum mulai")
    : pdLangkah_(finBeres ? "su" : "ja", "Finishing dan QC", '<b>' + pdN_(lolos) + '</b> pcs lolos',
      (menunggu > 0 ? pdKb_(pdN_(menunggu) + " pcs menunggu diterima", "dari " + line.filter(function (x) { return num(x.setorMenunggu) > 0; }).map(function (x) { return pdE_(x.namaLine || x.idLine); }).join(", "), pdKbTombol_("Terima", "terimaPO", po, "konfset")) : "") +
      (belum > 0 ? pdKb_(pdN_(belum) + " pcs belum diperiksa", cacat, pdKbTombol_("Periksa", "ke", ke("qc"), "qc"))
        : belum < 0 ? pdKb_('<span class="pd-kun">' + pdN_(-belum) + ' pcs diperiksa tanpa setoran yang tercatat</span>', cacat) : cacat ? pdKb_(cacat.charAt(0).toUpperCase() + cacat.slice(1), "") : "") + tahan)));

  const w = (W.d && (W.d.daftar || [])[0]) || {}, siap = num(w.siap), pak = num(w.terpacking), kirim = num(w.terkirim), draf = (W.d && (W.d.draf || [])[0]) || null, kirimBeres = finBeres && siap <= 0 && pak <= 0 && !draf && kirim > 0;
  h.push(pdTungguLangkah_("Packing", W, po, "packing") || (siap <= 0 && pak <= 0 && kirim <= 0 ? pdLangkah_("be", "Packing", "belum mulai")
    : pdLangkah_(siap > 0 || draf || !finBeres ? "ja" : "su", "Packing", pak > 0 ? '<b>' + pdN_(pak) + '</b> pcs sudah dipacking' : siap > 0 ? "belum dipacking" : "yang lolos sudah terkirim semua",
      (siap > 0 ? pdKb_(pdN_(siap) + " pcs siap dipacking", w.sejak ? "lolos QC sejak " + pdTgl_(w.sejak) : "", pdKbTombol_("Packing", "ke", ke("kemas"), "kemas")) : "") +
      (draf ? pdKb_("Packing ke-" + pdN_(draf.kirimanKe) + " belum ditutup", pdE_(pdIsiDraf_(draf)), pdJ_("draf").buka ? pdKbTombol_("Lanjutkan", "fpKmsLanjut", po, "kemas") : pdKbTombol_("Lanjutkan", "ke", ke("kemas"), "kemas")) : "") +
      (num(w.kurang) > 0 ? pdKb_('<span class="pd-kun">' + pdN_(w.kurang) + ' pcs terkirim melebihi yang tercatat lolos QC</span>', "") : "") +
      (num(w.diLuarOrder) > 0 ? pdKb_('<span class="pd-kun">' + pdN_(w.diLuarOrder) + ' pcs lolos QC di luar rincian order</span>', "warna atau size-nya tidak ada di order, jadi tidak bisa dipacking") : ""))));
  h.push(pdTungguLangkah_("Kirim", W, po, "packing") || pdLangkah_(kirim <= 0 ? "be" : kirimBeres ? "su" : "ja", "Kirim", kirim > 0 ? '<b>' + pdN_(kirim) + '</b> dari ' + pdN_(w.order || order) + ' pcs terkirim' : "belum ada surat jalan"));
  return h.join("");
}
function pdSatuOrder_(po, balik) {
  const p = pdPO_(po) || { idPurchaseOrder: po }, n = pdNamaPO_(p, po), t = pdTarget_(p.deadlineIso), K = pdBagianPO_(po, "kuantitas"), akhir = pdAkhir_(po);
  const hb = typeof hbPindah_ === "function" && hbPindah_("detailorder"), bagian = hb ? hbBagian_(po) : "";   // simpro-halaman-baca.js; tanpa berkas itu, tombol Detail order dan perjalanannya saja
  return (balik ? '<button class="pd-bal" data-pd="order" data-v="" type="button">' + pdIkon_("kiri", 18) + 'Semua order</button>' : "") +
    '<div class="pd-kartu"><div class="pd-ordr"><div class="pd-ordk"><div><h2>' + pdE_(n.nama) + (n.gaya ? ' <i>' + pdE_(n.gaya) + '</i>' : "") + '</h2><p>' + pdE_(po) + (p.namaKlien ? ' &#183; ' + pdE_(p.namaKlien) : "") + '</p></div>' + (hb ? "" : pdTombol_("Detail order", "ke", "detailorder|" + po, "pd-kc")) + (pdBolehEdit_(akhir) ? pdTombol_("Edit order", "editPO", po, "pd-kc") : "") +
    '</div><div class="pd-sel3"><div>Order<b class="pd-num">' + pdN_(p.jumlah || (K.d && K.d.qtyOrder)) + '</b></div><div>Lolos QC<b class="pd-num">' + (K.d ? pdN_(K.d.qtySiapKirim) : K.galat ? "-" : "&#183;&#183;&#183;") + '</b></div><div class="pd-gl">' + (akhir ? 'Status<b>' + akhir + '</b>' : 'Deadline' +
    (p.deadlineIso ? ' <span class="pd-sel3t">' + pdTgl_(p.deadlineIso) + '</span>' : "") + '<b>' + (t.h === null ? "belum ada" : t.t) + '</b>') + '</div></div>' + pdSaranHtml_(p, akhir) + (hb ? hbPil_() : "") + '</div></div>' + (bagian || '<div class="pd-kartu"><div class="pd-jln">' + pdJalan_(po) + '</div></div>');
}
/** Menggambar saja. Yang memuat: membuka tab, memilih order, memilih daftar, tombol muat ulang, dan sesudah menyimpan. */
function pdGambarOrder_() {
  const el = pdPanelEl_("pdorder"); if (!el || !PD_S.siap) return;
  if (!PD_S.order && PD_S.daftar !== "berjalan" && typeof HB_S === "object" && HB_S.sisi !== "jalan") PD_S.daftar = "berjalan";   // Rincian, Kiriman, Laporan tanpa order (kotak Cari, tab lama): ordernya dipilih dari Berjalan, bukan dari pengajuan atau arsip
  const L = pdLebar_();
  if (!L) {
    if (PD_S.order) pdTulis_(el, pdSatuOrder_(PD_S.order, true)); else { const v = pdDaftarKini_(); pdTulis_(el, '<div class="pd-kartu">' + pdDaftarPilihan_(v, pdTampilDaftar_(v), "") + '</div>'); }
    return;
  }
  if (PD_S.order) PD_S.daftar = pdDaftarDari_(PD_S.order);   // laptop: daftar kiri = kelompok order yang terbuka di kanan (kotak Cari, tab lama, pengajuan yang jadi order)
  const v = pdDaftarKini_(), a = pdTampilDaftar_(v), po = v === "ajuan" ? "" : PD_S.order || (a[0] ? pdT_(a[0].idPurchaseOrder) : "");   // yang paling atas terbuka lebih dulu
  if (po && !PD_S.order) { PD_S.order = po; pdMuatTampil_(); }   // satu-satunya muat dari sini, sekali: sesudahnya menggambar tidak pernah memanggil server
  const kanan = po ? pdSatuOrder_(po) : v === "ajuan" ? '<div class="pd-kartu">' + pdKosong_("Pilih satu pengajuan", "Lembar periksanya terbuka di tengah layar.") + '</div>' : "";
  const kol = el.querySelector(".pd-kol"), cap = po + "|" + (typeof HB_S === "object" ? HB_S.sisi : ""), turun = kol && el.__pdCap === cap ? kol.scrollTop : 0;   // kolom kanan bergulir sendiri: membuka satu baris di bawah tidak melemparnya ke atas
  pdTulis_(el, '<div class="pd-dk pd-dkc"><div class="pd-kartu">' + pdDaftarPilihan_(v, a, po) + '</div><div class="pd-kol">' + kanan + '</div></div>');
  el.__pdCap = cap; if (turun) el.querySelector(".pd-kol").scrollTop = turun;
}

/* ============================================================
 * TAB SEMUA MENU
 * ============================================================ */

/**
 * Pilihan Femri 17 Des 2026 (opsi B): bukan lagi 35 tombol per fase, melainkan menurut keperluannya. Tiap isi = [tab, keterangan]; NAMANYA selalu dari
 * SP_FASE_PETA lewat spNamaSub_ (simpro-spk.js), satu sumber dengan jejak, deret subtab, dan label kotak Cari (RJD_CARI_TUJUAN).
 *   catat   form, urut kerja. Yang bukan bagian pemakai dilipat di "Bagian lain": boleh dibuka, tidak bisa mengisi.
 *   lihat   laporan dan daftar; tab yang baru lahir di peta dan belum disebut di sini ikut tampil di ujungnya.
 *   jarang  belum pernah ada catatannya sejak ada (pola, sampel, approval, pbeli, terima), atau sudah ikut form
 *           lain (qcpot di Hasil Potong, qcjahit di Setoran) -- diukur 17 Des 2026. BTJ juga masih kosong, tapi menunya baru lahir 15 Des 2026.
 *           Akun yang formnya HANYA ada di sini (bagian sampel) mendapatkannya di depan: lihat pdGambarMenu_.
 *   ikut    sudah jadi tombol di kartu lain, jadi tidak ditampilkan: Potongan Keluar = "Diambil klien" di kartu Bagi ke Line (17 Des 2026; baru 2 catatan
 *           sejak ada). Kalau kartunya gagal dimuat, menunya muncul lagi di "jarang" dan membuka form lamanya.
 * Laporan per PO, Siap Kirim, Terkirim, dan Detail Order (21 Des 2026) sudah jadi bagian satu order di tab Order, jadi disaring pdIsiMenu_ selama
 * simpro-halaman-baca.js terpasang (hbPindah_).
 */
const PD_MENU = {
  catat: [["ordermasuk", "proofing pengajuan dan klien baru"], ["marker", "susunan size dan panjang marker"], ["gelar", "lapis dan kain yang terpakai"], ["cutting", "jumlah jadi dan cacat potong"],
    ["bagi", "berapa pcs untuk line mana"], ["siapkan", "potongan siap diambil line"], ["konfpot", "line menerima potongannya"], ["setor", "hasil jahit line dan cacat jahit"], ["konfset", "finishing menerima hasil jahit"],
    ["qc", "lolos, dibetulkan, atau afkir"], ["btj", "barang tidak jadi"], ["kemas", "isi plastik dan karung"]],
  lihat: [["lprpo", "satu order dari potong sampai kirim"], ["lprselisih", "order yang jumlahnya tidak cocok"], ["riw", "catatan terakhir, batalkan yang salah"], ["qcring", "berapa yang cacat dan apa cacatnya"],
    ["stok", "lolos QC, belum dikirim"], ["terkirim", "barang yang sudah dikirim"], ["detailorder", "warna dan size satu order"], ["orderan", "di tab Order, pilihan Selesai dan Batal"], ["spkrekap", "cetak SPK, pekerjaan tiap line"],
    ["gudang", "sisa bahan di gudang"], ["mrp", "bahan yang kurang untuk order"], ["sop", "panduan kerja tiap bagian"]],
  data: [["mwarna"], ["msize"], ["mkain"]],
  jarang: [["pola", "pecah pola dan lamanya"], ["sampel", "pembuatan sampel dan lamanya"], ["approval", "persetujuan sampel oleh klien"], ["qcpot"], ["qcjahit"], ["pbeli"], ["terima"]],
  ikut: [["keluar", "potongan yang keluar ke klien"]]
};
/** Kartu "Potongan diambil klien" (simpro-bagi-line.js) ada atau tidak; tanpa itu yang dipakai form lamanya. */
function pdKlien_() { return typeof FP_PO === "object" && typeof FP_PO.keluar === "function"; }
function pdLencana_(tab) {
  return PD_KERJA.filter(function (j) { return j.tab === tab && (j.bag !== "Order" || pdBisaOrder_()) && pdData_(j.sumber).jam; }).reduce(function (n, j) { return n + pdBarisJ_(j).length; }, 0);
}
/** Satu kelompok PD_MENU yang boleh tampil: [{ t: tab, n: nama, k: keterangan, b: boleh mengisi, j: jumlah yang menunggu }]. */
function pdIsiMenu_(g) {
  const peta = {}, kenal = {};
  SP_FASE_PETA.forEach(function (f) { f[2].forEach(function (s) { peta[s[0]] = [spNamaSub_(s), f[1]]; }); });
  Object.keys(PD_MENU).forEach(function (x) { PD_MENU[x].forEach(function (m) { kenal[m[0]] = true; }); });
  const baru = g === "lihat" ? Object.keys(peta).filter(function (t) { return !kenal[t]; }).map(function (t) { return [t, peta[t][1]]; }) : [];
  return PD_MENU[g].concat(baru, g === "jarang" && !pdKlien_() ? PD_MENU.ikut : []).filter(function (m) { return peta[m[0]] && spTabBoleh_(m[0]) && !(typeof hbPindah_ === "function" && hbPindah_(m[0])); })
    .map(function (m) { return { t: m[0], n: peta[m[0]][0], k: m[1] || "", b: pdBoleh_(m[0]), j: pdLencana_(m[0]) }; });
}
function pdMenuTombol_(x, kls, isi, kunci) {
  return '<button class="' + kls + '" data-pd="ke" data-v="' + x.t + '|"' + (kunci ? ' title="Hanya bisa dilihat"' : "") + ' type="button">' + isi + (x.j ? '<span class="pd-len">' + pdN_(x.j) + '</span>' : "") + (kunci ? pdIkon_("kunci", 13) : "") + '</button>';
}
function pdMenuBaris_(x, kunci) { return pdMenuTombol_(x, "pd-mi", '<span><b>' + pdE_(x.n) + '</b><i>' + pdE_(x.k) + '</i></span>', kunci); }
function pdMenuCip_(x) { return pdMenuTombol_(x, "pd-mc", pdE_(x.n), !x.b); }
function pdMenuLipat_(k, judul, ket, isi) {
  const buka = !!PD_S.lipat[k];
  return '<button class="pd-lp" data-pd="menuLipat" data-v="' + k + '" aria-expanded="' + buka + '" type="button"><b>' + judul + '</b><i>' + ket + '</i>' + pdIkon_("bawah") + '</button>' + (buka ? isi : "");
}
function pdGambarMenu_() {
  const el = pdPanelEl_("pdmenu"); if (!el || !PD_S.siap) return;
  const c = pdIsiMenu_("catat"), lain = c.filter(function (x) { return !x.b; }), li = pdIsiMenu_("lihat"), da = pdIsiMenu_("data");
  let mil = c.filter(function (x) { return x.b; }), ja = pdIsiMenu_("jarang");
  if (!mil.length) { mil = ja.filter(function (x) { return x.b && x.k && SP_BAGIAN_TAB[x.t]; }); ja = ja.filter(function (x) { return mil.indexOf(x) === -1; }); }
  const catat = (mil.length ? mil.map(function (x) { return pdMenuBaris_(x, false); }).join("") : '<div class="pd-cttn">Tidak ada form yang menjadi bagianmu.</div>') +
    (lain.length ? pdMenuLipat_("lain", "Bagian lain", lain.length + " menu, hanya bisa dilihat", lain.map(function (x) { return pdMenuBaris_(x, true); }).join("")) : "");
  const lihat = li.map(function (x) { return pdMenuBaris_(x, false); }).join(""), data = da.length ? '<div class="pd-dta"><b>Daftar data</b><div>' + da.map(pdMenuCip_).join("") + '</div></div>' : "";
  const jarang = ja.length ? pdMenuLipat_("jarang", "Jarang dipakai", PD_S.lipat.jarang ? "QC Potong dan QC Jahit sudah ikut Hasil Potong dan Setoran." : ja.length + " menu: " + ja.slice(0, 2).map(function (x) { return pdE_(x.n); }).join(", ") + ", dan lainnya",
    '<div class="pd-lpi">' + ja.map(pdMenuCip_).join("") + '</div>') : "";
  if (pdLebar_()) {
    const kep = function (a, b) { return '<div class="pd-kj"><h2>' + a + '</h2><span>' + b + '</span></div>'; };
    pdTulis_(el, '<div class="pd-dkm"><div class="pd-kartu">' + kep("Mencatat", "urut kerja") + catat + '</div><div><div class="pd-kartu">' + kep("Melihat", "laporan, stok, dan data") + '<div class="pd-mi2">' + lihat + '</div>' + data + '</div>' +
      (jarang ? '<div class="pd-kartu">' + jarang + '</div>' : "") + '</div></div>');
    return;
  }
  const sisi = PD_S.sisi || (mil.length ? "catat" : "lihat");
  pdTulis_(el, '<div class="pd-kartu"><div class="pd-sisi">' + [["catat", "Mencatat", mil.length], ["lihat", "Melihat", li.length + (da.length ? 1 : 0)]].map(function (x) {
    return '<button data-pd="menuSisi" data-v="' + x[0] + '" aria-pressed="' + (x[0] === sisi) + '" type="button">' + x[1] + '<span>' + x[2] + '</span></button>';
  }).join("") + '</div>' + (sisi === "catat" ? catat : lihat + data) + jarang + '</div>');
}

/* ============================================================
 * KARTU MELAYANG (#pd-ml)
 * ============================================================
 * Kotak tanya dan form pendek memakai rjdKartu_ (simpro-global.js). #pd-ml untuk yang isinya daftar atau angka per size. Semua yang diketik
 * disimpan di PD_ML, jadi kartunya boleh digambar ulang kapan saja tanpa kehilangan isian. Tidak memakai <form>: Enter di kotak angka pindah ke
 * kotak berikutnya, bukan menyimpan. Klik di luar kartu menutup hanya kalau belum ada yang diketik.
 *
 * Satu kartu = PD_KARTU[nama](m) -> { judul, siapa, atas (di antara kepala dan isi), isi, kaki, bd, kls, kakiKls, lebar, tanya }, boleh punya
 * .hitung(m) (dipanggil tiap angka diketik; hanya menulis ulang yang tidak berisi kotak isian) dan .segar(m, apa) (ada data baru tiba). */

const PD_KARTU = {
  kabar: function (m) {
    return { judul: pdE_(m.judul), isi: '<p class="pd-lun">' + pdE_(m.teks) + '</p>' + m.baris.map(function (b) { return '<div class="pd-kb"><div><div class="pd-kn">' + pdE_(b.n) + '</div>' + (b.k ? '<div class="pd-kk">' + pdE_(b.k) + '</div>' : "") + '</div></div>'; }).join(""), kaki: pdTombol_("Mengerti", "tutup", "", "pd-ut") };
  },
  bagian: function () {
    const saya = pdBagianSaya_(), kini = pdBagianPilih_();
    const a = [""].concat(saya.length > 1 ? ["saya"] : [], PD_BAGIAN.filter(function (b) { return b !== "Order" || pdBisaOrder_(); }));
    return { judul: "Tampilkan pekerjaan", siapa: "Pilihannya diingat. Staf langsung melihat bagiannya sendiri.", isi: '<div class="pd-kisi">' + a.map(function (b) {
      const j = pdJenis_(b), tahu = j.every(function (x) { return pdData_(x.sumber).jam; });   // jumlahnya hanya disebut kalau daftarnya memang sudah dimuat
      return '<button aria-pressed="' + (b === kini) + '" data-pd="pilihBagian" data-v="' + b + '" type="button">' + pdBagianNama_(b) + (tahu ? '<span class="pd-len">' + j.reduce(function (n, x) { return n + pdBarisJ_(x).length; }, 0) + '</span>' : "") + '</button>';
    }).join("") + '</div>' };
  },
  catat: function () {
    return { judul: "Mau mencatat apa?", isi: pdCatatBoleh_().map(function (g) {
      return '<p class="pd-lb">' + g[0] + '</p><div class="pd-kisi">' + g[1].map(function (x) { return '<button data-pd="catatKe" data-v="' + x[0] + '" type="button">' + x[1] + (x[0] === "qcjahit" && pdBoleh_("setor") ? " (ikut setoran)" : x[0] === "qcpot" && pdQcPotongIkut_() ? " (ikut hasil potong)" : "") + '</button>'; }).join("") + '</div>';
    }).join("") };
  },
  pilih: function (m) {
    return { judul: m.judul || m.nama + " untuk order yang mana?", siapa: m.siapa || "", atas: m.atas || "", bd: "pd-rt", isi: '<div class="pd-cari pd-cari-ml">' + pdIkon_("cari", 16) + '<input id="pd-ml-cari" type="search" aria-label="Cari order" placeholder="Cari order, klien, atau artikel" autocomplete="off" data-pd-isi="cariMl" value="' + pdE_(m.cari) + '"></div><div id="pd-ml-hasil">' + pdPilihHasil_(m) + '</div>' };
  },
  cetak: function (m) { return { judul: "Cetak pengajuan", siapa: pdE_(m.nama), isi: '<div class="pd-aksi">' + pdCetakHtml_(m.id) + '</div>' }; },
  cara: function (m) {
    const p = typeof SP_PANDUAN !== "undefined" && SP_PANDUAN[m.tab];
    return { judul: pdE_(p ? p.judul : "Cara mengisi"), isi: '<div class="pd-cara">' + (p ? p.isi : []).map(function (x) { return '<div><b>' + pdE_(x[0]) + '</b><span>' + pdE_(x[1]) + '</span></div>'; }).join("") + '</div>', kaki: m.dari ? pdTombol_("Kembali ke form", "balik", "", "pd-ut") : "" };
  },
  selisih: pdKartuSelisih_, terimaPO: pdKartuTerimaPO_, setor: pdKartuSetor_, tercatat: pdKartuTercatat_
};
PD_KARTU.selisih.hitung = pdSelisihHitung_;
function pdPilihHasil_(m) {
  const a = (window.SP_DAFTAR_PO || []).concat(m.selesai && pdT_(m.cari) ? window.SP_DAFTAR_PO_SELESAI || [] : []).filter(function (p) { return pdCocokPO_(p, m.cari); }).sort(pdUrutPO_), dulu = a.filter(function (p) { return m.tahap && (PD_TAHAP[pdTahapKe_(p.tahap)] || [])[1] === m.tahap; });
  const baris = function (g) { return g.map(function (p) { return pdBarisOrder_(p, false, m.aksi || "pilihPO"); }).join(""); };
  if (!a.length) return (window.SP_DAFTAR_PO || []).length ? pdKosong_("Tidak ada yang cocok", "Coba nomor PO, nama artikel, atau klien.") : window.SP_PO_STATUS === "galat" ? pdUlangHtml_(pdT_(window.SP_PO_GALAT) || "Daftar order gagal dimuat.", "ulangPO", "") : spMuatHtml_("Memuat daftar order...");
  const lain = a.filter(function (p) { return dulu.indexOf(p) === -1; });
  return pdGrup_(m.tahap === "Sewing" ? "Sedang dijahit" : "Sedang di " + m.tahap, dulu.length + " order", baris(dulu)) + pdGrup_(dulu.length ? "Order lain" : "Semua order", lain.length + " order", baris(lain));
}

function pdMlBuka_(m) { PD_ML = m; m.pesan = m.pesan || null; pdMlGambar_(true); }
function pdMlTutup_() { const el = document.getElementById("pd-ml"); PD_ML = null; if (el && el.open) el.close(); }
/** Kartu yang isinya bergantung pada data yang baru tiba digambar ulang; form yang sedang diisi hanya kalau memang menunggunya. */
function pdMlSegar_(apa, v, b) {
  const m = PD_ML; if (!m) return;
  if (PD_KARTU[m.j].segar) { PD_KARTU[m.j].segar(m, apa, v, b); return; }
  if (apa === "antrean" && (m.j === "terimaPO" || m.j === "bagian") && !m.sibuk) pdMlGambar_(false, true);
  if (apa === "daftarPO" && m.j === "pilih") { const h = document.getElementById("pd-ml-hasil"); if (h) pdTulis_(h, pdPilihHasil_(m)); }
  if (apa === "po" && b === "rantai" && m.j === "setor" && m.po === v && !m.sibuk) { pdSetorPilihOto_(m); pdMlGambar_(false, true); }
}
/** baru = kartu lain, mulai dari atas. segar = data tiba: kalau bedanya hanya nilai kotak isian (yang sedang diketik orang), tidak disentuh. */
function pdMlGambar_(baru, segar) {
  const m = PD_ML; if (!m) return;
  let el = document.getElementById("pd-ml");
  if (!el) {
    el = document.createElement("dialog"); el.id = "pd-ml"; el.setAttribute("aria-labelledby", "pd-ml-judul");
    let luar = false;
    el.addEventListener("mousedown", function (ev) { luar = ev.target === el; });
    el.addEventListener("click", function (ev) { if (ev.target === el && luar && !(PD_ML && PD_ML.kotor)) el.close(); });
    el.addEventListener("close", function () { if (el.open) return; PD_ML = null; el.innerHTML = ""; });   // tiba belakangan: kartu bisa sudah dibuka lagi
    if (window.visualViewport) window.visualViewport.addEventListener("resize", function () { el.style.setProperty("--pd-tinggi", Math.round(window.visualViewport.height) + "px"); });   // papan ketik HP memendekkan layar
    document.body.appendChild(el);
  }
  const g = PD_KARTU[m.j](m), cap = [g.judul, g.siapa, g.atas, g.isi, g.kaki].join("|").replace(/ value="[^"]*"/g, "");
  if (segar && el.open && el.__cap === cap) return;
  el.__cap = cap;
  const bdLama = baru ? null : el.querySelector(".pd-ml-bd"), y = bdLama ? bdLama.scrollTop : 0, f = document.activeElement, idF = !baru && f && el.contains(f) ? f.id : "";
  const letak = idF && typeof f.selectionStart === "number" ? f.selectionStart : null;
  el.className = "pd-ml" + (g.lebar ? " pd-lb2" : "") + (g.kls ? " " + g.kls : "");
  el.innerHTML = '<div class="pd-ml-dlm" tabindex="-1" autofocus><div class="pd-ml-kep"><div><h2 id="pd-ml-judul">' + g.judul + '</h2>' + (g.siapa ? '<p>' + g.siapa + '</p>' : "") + '</div><div class="pd-ml-kn">' +
    (g.tanya ? '<button aria-label="Cara mengisi" data-pd="cara" data-v="' + g.tanya + '" type="button">' + pdIkon_("tanya", 20) + '</button>' : "") + '<button aria-label="Tutup" data-pd="tutup" type="button">' + pdIkon_("tutup", 20) + '</button></div></div>' + (g.atas || "") +
    '<div class="pd-ml-bd' + (g.bd ? " " + g.bd : "") + '">' + g.isi + '</div><p class="pd-ml-pesan" id="pd-ml-pesan" role="alert" hidden></p>' + (g.kaki ? '<div class="pd-ml-kaki' + (g.kakiKls ? " " + g.kakiKls : "") + '">' + g.kaki + '</div>' : "") + '</div>';
  if (m.pesan) pdMlPesan_(m.pesan.t, m.pesan.galat);
  if (m.j === "setor") pdSetorHitung_(); else if (PD_KARTU[m.j].hitung) PD_KARTU[m.j].hitung(m);
  if (!el.open) el.showModal();
  if (!baru) {
    const bd = el.querySelector(".pd-ml-bd"); if (bd) bd.scrollTop = y;
    const b = (idF && document.getElementById(idF)) || el.querySelector(".pd-ml-dlm");   // fokus tetap di dalam kartu walau tombolnya baru digambar ulang
    b.focus({ preventScroll: true }); if (letak !== null) { try { b.setSelectionRange(letak, letak); } catch (e) { /* jenis isian tanpa kursor */ } }
  }
}
function pdMlPesan_(teks, galat) {
  if (PD_ML) PD_ML.pesan = teks ? { t: teks, galat: !!galat } : null;
  const p = document.getElementById("pd-ml-pesan"); if (!p) return;
  p.textContent = teks || ""; p.hidden = !teks; p.classList.toggle("pd-ml-galat", !!galat);
}
/** Kegagalan yang tiba sesudah kartunya ditutup tetap harus terbaca. */
function pdMlGagal_(m, judul, teks) {
  if (PD_ML === m) { m.sibuk = ""; pdMlGambar_(); pdMlPesan_(teks, true); }
  else if (!document.getElementById("rjd-sesi-habis")) pdKabarTetap_(judul, teks);   // sesi habis: lapisan "login ulang" yang harus terlihat, bukan kartu di atasnya
}
function pdTombolUtama_(m, teks, aksi) { return '<button class="pd-btn pd-ut" data-pd="' + aksi + '" type="button"' + (m.sibuk ? " disabled" : "") + '>' + (m.sibuk || teks) + '</button>'; }
function pdIsian_(id, label, isi, medan, opsi) { return '<label class="pd-fl"><span>' + label + '</span><input id="' + id + '" data-pd-isi="' + medan + '" value="' + pdE_(isi) + '" autocomplete="off" ' + (opsi || 'type="text" maxlength="80"') + '></label>'; }

/* ---------- selisih ---------- */

function pdSelisih_(k, id) {
  const j = pdJ_(k), x = pdData_(k).baris.filter(function (y) { return y.id === id; })[0];
  if (!x || pdHanyaLihat_(j)) return;
  const isi = {}; Object.keys(x.size).forEach(function (s) { if (Number(x.size[s]) > 0) isi[s] = String(x.size[s]); });
  pdMlBuka_({ j: "selisih", k: k, x: x, isi: isi, kenapa: "" });
}
function pdKartuSelisih_(m) {
  const x = m.x, r = pdRupa_(x), asal = pdT_(x.asli && x.asli.asalPindah);
  return { judul: "Catat selisih", siapa: pdE_([r.nama, x.warna].filter(Boolean).join(" ")) + ' &#183; ' + pdE_(x.po) + ' &#183; ' + pdE_(x.line), bd: "pd-form",
    isi: '<div class="pd-wr"><div class="pd-wrk"><div><b>Isi jumlah yang benar-benar diterima</b><span class="pd-num">tercatat ' + pdN_(x.pcs) + ' pcs</span></div></div>' + Object.keys(m.isi).map(function (s, i) {
      return '<label class="pd-ssz">' + pdE_(s) + '<span>tercatat <b class="pd-num">' + pdN_(x.size[s]) + '</b></span><input id="pd-s-' + i + '" inputmode="numeric" autocomplete="off" type="text" enterkeyhint="next" data-pd-qty="' + pdE_(s) + '" value="' + pdE_(m.isi[s]) + '"></label>';
    }).join("") + '</div>' + (asal ? '<p class="pd-cttn pd-kotak" id="pd-pin-selisih" hidden></p>' : "") + pdIsian_("pd-kenapa", "Kenapa berbeda", m.kenapa, "kenapa", 'type="text" maxlength="300" placeholder="mis. ' + (asal ? "tertinggal saat dikirim" : "2 pcs cacat, kembali ke line") + '"') + pdIsian_("pd-nama", "Nama yang menerima", PD_S.nama, "nama"),
    kaki: pdTombol_("Batal", "tutup", "") + pdTombolUtama_(m, m.nol ? "Ya, tidak ada yang diterima" : "Simpan selisih", "simpanSelisih") };
}
/** Pindahan yang jumlahnya berbeda: selisihnya jadi tanggungan line asal (gs pindah-line.js), dan itu disebut sambil angkanya diketik. Kotak kosong = belum dihitung. */
function pdSelisihHitung_(m) {
  const p = document.getElementById("pd-pin-selisih"); if (!p) return;
  let kurang = 0, lebih = 0; Object.keys(m.isi).forEach(function (s) { const d = pdT_(m.isi[s]) === "" ? 0 : (parseInt(m.isi[s], 10) || 0) - (Number(m.x.size[s]) || 0); if (d < 0) kurang -= d; else lebih += d; });
  const asal = '<b>' + pdE_(m.x.asli.asalPindah) + '</b>';
  p.hidden = !kurang && !lebih;
  p.innerHTML = '<span>' + [kurang ? 'Kurang <b>' + pdN_(kurang) + ' pcs</b>. Yang kurang kembali tercatat di ' + asal + ', jadi tinggal dicari di sana.' : "", lebih ? 'Lebih <b>' + pdN_(lebih) + ' pcs</b>. Jatah ' + asal + ' ikut berkurang sebanyak itu.' : ""].filter(Boolean).join(" ") + '</span>';
}
function pdSimpanSelisih_() {
  const m = PD_ML; if (!m || m.j !== "selisih" || m.sibuk || pdHanyaLihat_(pdJ_(m.k))) return;
  const s = Object.keys(m.isi), kosong = s.filter(function (z) { return pdT_(m.isi[z]) === ""; }), q = {};
  if (kosong.length) return pdMlPesan_("Kotak " + kosong.join(", ") + " masih kosong. Isi 0 kalau memang tidak ada yang diterima.", true);
  s.forEach(function (z) { q[z] = parseInt(m.isi[z], 10) || 0; });
  if (s.every(function (z) { return q[z] === Number(m.x.size[z]); })) return pdMlPesan_("Angkanya sama dengan yang tercatat. Kalau memang cocok, pakai Terima sesuai.", true);
  if (!pdT_(m.kenapa)) return pdMlPesan_("Tulis dulu kenapa jumlahnya berbeda. Selisih tanpa keterangan tidak menolong siapa pun saat ditelusuri nanti.", true);
  if (!pdT_(PD_S.nama)) return pdMlPesan_("Isi dulu nama yang menerima.", true);
  const total = s.reduce(function (t, z) { return t + q[z]; }, 0);
  if (!total && !m.nol) { m.nol = true; pdMlGambar_(); return pdMlPesan_("Semua size diisi 0, artinya tidak ada satu pun yang diterima. Tekan sekali lagi kalau memang begitu. Kalau sebagian diterima, isi jumlahnya per size.", true); }
  if (!pdSesi_()) return;
  const fin = m.k === "tfin", isi = { nolSemua: !total, catatan: pdT_(m.kenapa), diterimaOleh: pdT_(PD_S.nama) };
  const payload = Object.assign(fin ? { idSetoran: m.x.id, sesuai: false, diterima: q } : { idDistribusi: m.x.id, cocok: false, sizeQtyDiterima: q }, isi);
  m.sibuk = "Menyimpan..."; pdMlPesan_(""); pdMlGambar_();
  pdKirim_(fin ? "konfirmasiTerimaSetoran" : "konfirmasiTerima", payload).then(function (r) {
    if (!r.h) { if (r.putus) pdMuatSumber_(m.k, true); return pdMlGagal_(m, "Selisih belum tersimpan", r.putus ? PD_PUTUS : r.teks); }
    pdBuang_(m.k, [m.x.id]); spSesudahTulis_("konfirmasi"); if (PD_ML === m) pdMlTutup_(); pdSesudah_(PD_TURUNAN[m.k]);
    pdKabar_(pdN_(total) + " dari " + pdN_(m.x.pcs) + " pcs diterima, selisihnya tercatat.");
  });
}

/* ---------- menerima setoran satu order (dari tab Order) ---------- */

function pdTerimaPO_(po) { if (pdHanyaLihat_(pdJ_("tfin"))) return; pdMlBuka_({ j: "terimaPO", po: po, pilih: null }); pdMuatSumber_("tfin", true); }
function pdBarisTfinPO_(po) { return pdData_("tfin").baris.filter(function (x) { return x.po === po; }).sort(pdUrut_); }
function pdKartuTerimaPO_(m) {
  const D = pdData_("tfin"), a = pdBarisTfinPO_(m.po), n = pdNamaPO_(pdPO_(m.po), m.po), g = { judul: "Terima setoran di finishing", siapa: pdE_(n.nama) + ' &#183; ' + pdE_(m.po), bd: "pd-rt" };
  if (D.jalan && !m.pilih) return Object.assign(g, { isi: spMuatHtml_("Memuat setoran...") });
  if (D.galat && !a.length) return Object.assign(g, { isi: pdUlangHtml_(D.galat, "ulang", "tfin") });
  if (!a.length) return Object.assign(g, { isi: pdKosong_("Tidak ada yang menunggu", "Setoran order ini sudah diterima semua.") });
  if (!m.pilih) { m.pilih = {}; a.forEach(function (x) { m.pilih[x.id] = true; }); }
  return Object.assign(g, { isi: a.map(function (x) {
    return pdBarisCek_(x, '<input type="checkbox" data-pd-cekpo="1" data-id="' + pdE_(x.id) + '" aria-label="Pilih ' + pdE_([x.warna, x.line].join(", ")) + '"' + (m.pilih[x.id] ? " checked" : "") + '>', true);
  }).join("") + '<div class="pd-form">' + pdIsian_("pd-nama", "Nama yang menerima", PD_S.nama, "nama") + '<p class="pd-lun">Pastikan semuanya sudah dihitung. Yang jumlahnya berbeda: centang satu itu saja, lalu Ada selisih.</p></div>',
    kaki: pdTombol_("Ada selisih", "selisihPO", "") + pdTombolUtama_(m, "Terima sesuai", "simpanTerimaPO") });
}
function pdSimpanTerimaPO_() {
  const m = PD_ML; if (!m || m.j !== "terimaPO" || m.sibuk || !m.pilih || pdHanyaLihat_(pdJ_("tfin"))) return;
  const p = pdBarisTfinPO_(m.po).filter(function (x) { return m.pilih[x.id]; });
  if (!p.length) return pdMlPesan_("Centang dulu yang mau diterima.", true);
  if (!pdT_(PD_S.nama)) return pdMlPesan_("Isi dulu nama yang menerima.", true);
  if (!pdSesi_()) return;
  m.sibuk = "Menyimpan..."; pdMlPesan_(""); pdMlGambar_();
  pdKirimTerima_("tfin", p, pdT_(PD_S.nama)).then(function (r) { if (r === true) { if (PD_ML === m) pdMlTutup_(); } else pdMlGagal_(m, "Belum tersimpan", r); });
}

/* ============================================================
 * CATAT SETORAN KE FINISHING
 * ============================================================
 * Rute dan bentuk kirimannya sama dengan subtab lama (spSimpanSetoran), ditambah ID Permintaan dan jawaban QC Jahit. Angka yang diketik disimpan di draf yang SAMA
 * (kunci dan bentuk spDraftKunci_("setoran")): pindah ke form lama di tengah jalan tidak menghilangkan ketikan, dan sesudah tersimpan form lama
 * tidak menawarkan angka itu lagi. */

function pdSetor_(po, idLine) {
  if (!pdBoleh_("setor")) { pdKabarTetap_("Tidak bisa disimpan", "Setoran ke finishing diisi bagian Sewing."); return; }
  const L = PD_SETOR;
  if (L && L.po === po && (!pdT_(idLine) || pdT_(idLine) === L.idLine) && (L.sibuk || L.gantung || L.susul)) { if (L.gantung) L.pesan = { t: FP_PUTUS_JARING, galat: true }; pdMlBuka_(L); return; }
  const t = new Date();
  const m = { j: "setor", po: po, idLine: pdT_(idLine), jenis: "Jadi Baju", isi: {}, ada: null, dj: null, djSebab: "", djKet: "", w: -1, kunci: rjdKunciKirimBaru_(), gantung: false, susul: null, kiriman: null, tgl: t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0"), dari: "", oleh: "", cat: "", data: null, muat: false, galat: "", pulih: 0 };
  const R = pdBagianPO_(po, "rantai"); if (!R.d) { if (!R.jalan) pdMuatPO_(po, 0, "rantai"); } else pdMuatPO_(po, 60000);
  pdSetorPilihOto_(m); pdMlBuka_(m);
  if (pdQcTanya_(m)) fpQMaster_();   // daftar jenis cacatnya sudah ada waktu "Ada" ditekan
  if (m.idLine) pdSetorMuat_(m);
}
function pdSetorLine_(m) { const R = pdBagianPO_(m.po, "rantai"); return ((R.d && R.d.daftar) || []).filter(function (x) { return Number(x.keluar) > 0; }); }
/** Line terpilih sendiri hanya kalau tidak ada pilihan lain, atau staf ini memang memegang tepat satu dari line itu. */
function pdSetorPilihOto_(m) {
  if (m.idLine) return;
  const a = pdSetorLine_(m), saya = a.filter(function (x) { return (window.SP_ID_LINE || []).indexOf(pdT_(x.idLine)) !== -1; }), x = a.length === 1 ? a[0] : saya.length === 1 ? saya[0] : null;
  if (x) { m.idLine = pdT_(x.idLine); if (PD_ML === m) pdSetorMuat_(m); }
}
function pdDrafKunci_(m) { return "sp_draft_setoran_" + m.po + "_" + m.idLine; }
function pdDrafSimpan_(m) {
  if (!m.idLine) return;
  const isi = {}, lain = {}; Object.keys(m.isi).forEach(function (k) { if (pdT_(m.isi[k]) !== "") isi[k] = m.isi[k]; });
  Object.keys(m).forEach(function (k) { if (/^lain_\d+$/.test(k) && pdT_(m[k])) lain[k] = m[k]; });
  try { if (Object.keys(isi).length) sessionStorage.setItem(pdDrafKunci_(m), JSON.stringify({ t: Date.now(), isi: isi, jenis: m.jenis, ada: m.ada, dj: m.dj, djSebab: m.djSebab, djKet: m.djKet, lain: lain, kunci: m.kunci, gantung: m.gantung })); else sessionStorage.removeItem(pdDrafKunci_(m)); } catch (e) { /* mode privat: tanpa draf */ }
}
function pdDrafPulih_(m) {
  let d = null; try { d = JSON.parse(sessionStorage.getItem(pdDrafKunci_(m)) || "null"); } catch (e) { /* rusak = tidak ada */ }
  if (!d || !d.isi || !d.t || Date.now() - d.t > SP_DRAFT_UMUR_MS) return;
  let n = 0;
  pdSetorKotak_(m).forEach(function (k) { if (pdT_(m.isi[k.kunci]) === "" && pdT_(d.isi[k.kunci]) !== "") { m.isi[k.kunci] = pdT_(d.isi[k.kunci]); n++; } });
  m.pulih = n; if (!n) return;
  if (d.jenis) m.jenis = d.jenis;
  if (typeof d.ada === "boolean") m.ada = d.ada;
  if (d.dj === "1" || d.dj === "0") m.dj = d.dj;
  m.djSebab = PD_TJ_SEBAB.indexOf(d.djSebab) !== -1 ? d.djSebab : ""; m.djKet = pdT_(d.djKet);
  if (d.kunci) { m.kunci = d.kunci; m.gantung = !!d.gantung; }   // halaman dimuat ulang sebelum jawabannya tiba: tetap permintaan yang sama
  const ada = {}; pdSetorKotak_(m).forEach(function (k) { if (pdT_(m.isi[k.kunci]) !== "") ada[k.i] = true; });
  Object.keys(d.isi).forEach(function (k) { const a = k.split("|"); if (a[0] === "c" && ada[a[1]] && pdT_(d.isi[k]) !== "") m.isi[k] = pdT_(d.isi[k]); });
  Object.keys(d.lain || {}).forEach(function (k) { if (/^lain_\d+$/.test(k) && ada[k.slice(5)]) m[k] = pdT_(d.lain[k]); });
}
function pdSetorMuat_(m) {
  const id = m.idLine, urut = spMuatMulai_("pd_setor");
  m.data = null; m.isi = {}; pdQcBersih_(m); m.pulih = 0; m.muat = true; m.galat = "";
  pdBaca_("getLineUntukSetoran", { idPurchaseOrder: m.po, idLine: id }).then(function (d) {
    if (spMuatBasi_("pd_setor", urut) || PD_ML !== m) return false;
    m.muat = false;
    if (pdT_(d.idPurchaseOrder) !== m.po || pdT_(d.idLine) !== id) throw new Error("Server menjawab untuk order atau line lain. Pilih line-nya sekali lagi.");
    m.data = d; pdDrafPulih_(m); return true;
  }).catch(function (e) {
    if (spMuatBasi_("pd_setor", urut) || PD_ML !== m) return false;
    m.muat = false; m.data = null; m.galat = spPesanGalat_(e, "Sisa di line"); return true;
  }).then(function (kini) { if (kini) pdMlGambar_(); });
}
/** Kotak yang bisa diisi: size yang masih bersisa di tangan line. kunci = "<indeks baris>|<size>", sama dengan draf form lama. */
function pdSetorKotak_(m) {
  const h = [];
  ((m.data && m.data.baris) || []).forEach(function (b, i) { (m.data.sizeKolom || []).forEach(function (s) { const sisa = Number((b.sisa || {})[s]) || 0; if (Number((b.dipegang || {})[s]) > 0 && sisa > 0) h.push({ kunci: i + "|" + s, i: i, size: s, sisa: sisa }); }); });
  return h;
}
function pdKartuSetor_(m) {
  const n = pdNamaPO_(pdPO_(m.po), m.po), R = pdBagianPO_(m.po, "rantai"), a = pdSetorLine_(m), lama = pdTombol_("Buka form lama", "ke", "setor|" + m.po, "pd-kc");
  const g = { judul: "Catat setoran ke finishing", siapa: pdE_(n.nama) + ' &#183; ' + pdE_(m.po), bd: "pd-form", lebar: true, tanya: "setor" };
  let h;
  if (m.susul) return { judul: pdSusulApa_(m) + " belum tercatat", siapa: g.siapa, bd: "pd-form", isi: '<p>' + pdE_(m.susul) + '</p><p class="pd-lun">Coba lagi hanya mencatat ' + (m.kiriman.tidakJadi ? "barang tidak jadinya. Pengembaliannya" : "QC Jahit-nya. Setorannya") + ' tidak dicatat dua kali.</p>', kaki: pdTombol_("Nanti saja", "tutup", "") + pdTombolUtama_(m, "Coba lagi", "simpanSetor") };
  if (!R.d) return Object.assign(g, { isi: R.galat && !R.jalan ? pdUlangHtml_(R.galat, "ulangRinci", "rantai|" + m.po) + '<div>' + lama + '</div>' : spMuatHtml_("Memuat line...") });
  if (!a.length) return Object.assign(g, { isi: pdKosong_("Belum ada yang bisa disetor", "Potongan order ini belum dibagi ke line mana pun.", pdBoleh_("bagi") ? pdTombol_("Bagi ke line", "ke", "bagi|" + m.po, "pd-ut") : "") });
  h = '<div><span class="pd-lbl">Line penyetor</span><div class="pd-seg pd-segl">' + a.map(function (x) {
    const id = pdT_(x.idLine); return '<button aria-pressed="' + (id === m.idLine) + '" data-pd="setorLine" data-v="' + pdE_(id) + '" type="button">' + pdE_(pdT_(x.namaLine || id).replace(/^line\s+/i, "")) + '<small>sisa ' + pdN_(x.diLine) + '</small></button>';
  }).join("") + '</div></div><div><span class="pd-lbl">Jenis setoran</span><div class="pd-seg">' + [["Jadi Baju", "Jadi baju", "sudah dijahit"], ["Dikembalikan", "Dikembalikan", "masih potongan"]].map(function (x) {
    return '<button aria-pressed="' + (m.jenis === x[0]) + '" data-pd="setorJenis" data-v="' + x[0] + '" type="button">' + x[1] + '<small>' + x[2] + '</small></button>';
  }).join("") + '</div>' + (m.jenis === "Dikembalikan" ? '<p class="pd-lun pd-ket">Potongan yang dikembalikan tidak dihitung sebagai baju jadi dan keluar dari tangan line.</p>' : "") + '</div>';
  if (!m.idLine) h += '<div class="pd-wr">' + pdKosong_("Pilih line dulu", "Sisa per warna dan size muncul sesudah line dipilih.") + '</div>';
  else if (m.galat) h += pdUlangHtml_(m.galat, "setorLine", m.idLine) + '<div>' + lama + '</div>';
  else if (!m.data) h += spMuatHtml_("Memuat sisa di line...");
  else h += pdSetorTabel_(m) + (pdQcTanya_(m) ? pdQcHtml_(m) : m.jenis === "Dikembalikan" ? pdTjHtml_(m) : "") + '<div class="pd-dua">' + pdIsian_("pd-tgl", "Tanggal setor", m.tgl, "tgl", 'type="date"') + pdIsian_("pd-dari", "Disetorkan oleh", m.dari, "dari") +
    pdIsian_("pd-oleh", m.jenis === "Dikembalikan" && m.dj !== "0" ? "Diterima kembali oleh" : "Diterima oleh", m.oleh, "oleh", 'type="text" maxlength="80"' + (m.jenis === "Dikembalikan" ? "" : ' placeholder="boleh kosong"')) + pdIsian_("pd-cat", "Catatan", m.cat, "cat", 'type="text" maxlength="300" placeholder="boleh kosong"') + '</div>';
  h += '<button class="pd-taut" data-pd="tercatat" data-v="' + pdE_(m.po) + '" type="button">Setoran yang tercatat' + pdIkon_("kanan", 16) + '</button>';
  return Object.assign(g, { isi: h, kakiKls: "pd-tot", kaki: m.data ? '<div>Total disetor<br><b class="pd-num" id="pd-tot">0</b> pcs<span class="pd-btk pd-num" id="pd-tot-c"></span></div>' + pdTombolUtama_(m, "Simpan setoran", "simpanSetor") : "" });
}
function pdSetorTabel_(m) {
  const d = m.data, kotak = pdSetorKotak_(m), beda = pdUnik_(d.baris.map(function (b) { return pdT_(b.artikel) + "|" + pdT_(b.style); })).length > 1;
  const info = [["Jatah line sekarang", d.totalDipegang], ["Sudah disetor", d.totalSudahSetor], ["Masih di tangan line", (Number(d.totalDipegang) || 0) - (Number(d.totalSudahSetor) || 0)]];
  return '<div class="pd-sel3">' + info.map(function (x) { return '<div>' + x[0] + '<b class="pd-num">' + pdN_(x[1]) + '</b></div>'; }).join("") + '</div>' +
    (Number(d.totalMenungguKonfirmasi) > 0 ? '<p class="pd-cttn pd-kotak">' + pdN_(d.totalMenungguKonfirmasi) + ' pcs belum bisa disetor karena belum dikonfirmasi diterima line. Konfirmasi dulu di Terima potongan di line.</p>' : "") +
    (m.pulih ? '<div class="pd-galat pd-pulih"><span><b>' + m.pulih + ' angka yang tadi kamu ketik dipulihkan.</b> ' + (m.gantung ? "Jawaban simpannya tidak sampai: simpan sekali lagi, tidak akan tercatat dua kali." : "Ini belum tersimpan, periksa dulu.") + '</span>' + pdTombol_("Kosongkan", "setorKosong", "", "pd-kc") + '</div>' : "") +
    '<div class="pd-wr2">' + d.baris.map(function (b, i) {
      const k = kotak.filter(function (x) { return x.i === i; }), nama = '<b>' + pdE_(b.warna || b.style || b.artikel) + '</b>' + (beda ? '<span>' + pdE_([b.artikel, b.style].filter(Boolean).join(", ")) + '</span>' : "");
      const size = (d.sizeKolom || []).filter(function (s) { return Number((b.dipegang || {})[s]) > 0; });
      if (!size.length) return "";
      if (!k.length) return '<div class="pd-wr"><div class="pd-wrk"><div>' + nama + '<span>sudah disetor semua</span></div></div></div>';
      return '<div class="pd-wr"><div class="pd-wrk"><div>' + nama + '<span class="pd-num" data-pd-sub="' + i + '"></span></div>' + pdTombol_("Isi semua sisa", "setorPenuh", i, "pd-kc") + '</div>' + size.map(function (s, y) {
        const x = k.filter(function (z) { return z.size === s; })[0];
        return x ? '<label class="pd-ssz">' + pdE_(s) + '<span>sisa <b class="pd-num">' + pdN_(x.sisa) + '</b></span><input id="pd-q-' + i + '-' + y + '" inputmode="numeric" autocomplete="off" type="text" enterkeyhint="next" data-pd-qty="' + pdE_(x.kunci) + '" data-m="' + x.sisa + '" value="' + pdE_(m.isi[x.kunci]) + '"></label>'
          : '<div class="pd-ssz">' + pdE_(s) + '<span>sudah disetor</span><span></span></div>';
      }).join("") + '</div>';
    }).join("") + '</div>';
}
/* ---------- QC Jahit: satu pertanyaan di kartu setoran (keputusan Femri 16 Des 2026, opsi A) ----------
 * Jawabannya ikut kiriman setoran dan ditulis server bersama setorannya (qc-setoran.js, gs @524): m.ada null = dilewati, tidak ada catatan QC.
 * Angkanya di m.isi berkunci "c|<indeks baris>|<jenis>", jadi ikut draf; jenis FP_LAIN = diketik sendiri, namanya di m["lain_<indeks baris>"].
 * Dibetulkan = sudah beres dan ikut disetor. Yang masih dibetulkan belum disetor, jadi tidak pernah ditanyakan di sini. */

/** Hanya untuk baju jadi, dan hanya kepada yang boleh mencatat QC Jahit: jawaban dari bagian lain akan menolak setorannya juga. */
function pdQcTanya_(m) { return m.jenis !== "Dikembalikan" && pdBoleh_("qcjahit"); }
function pdQcBersih_(m) {
  Object.keys(m).forEach(function (k) { if (/^lain_\d+$/.test(k)) delete m[k]; });
  m.ada = null; m.dj = null; m.djSebab = ""; m.djKet = ""; m.w = -1; m.kunci = rjdKunciKirimBaru_(); m.gantung = false; m.susul = null; m.kiriman = null;
}
/** Warna yang jumlahnya diisi -> [{ i, nama, n: disetor, c: dibetulkan }]. Yang cacatnya terisi tetap disebut walau jumlahnya dihapus lagi. */
function pdQcWarna_(m) {
  const n = {}, c = {}, B = (m.data && m.data.baris) || [], nama = function (b) { return pdT_(b.warna || b.style || b.artikel); };
  pdSetorKotak_(m).forEach(function (k) { n[k.i] = (n[k.i] || 0) + (parseInt(m.isi[k.kunci], 10) || 0); });
  Object.keys(m.isi).forEach(function (k) { const a = k.split("|"); if (a[0] === "c") c[a[1]] = (c[a[1]] || 0) + (parseInt(m.isi[k], 10) || 0); });
  return B.map(function (b, i) {
    const kembar = B.filter(function (x) { return nama(x) === nama(b); }).length > 1;
    return { i: i, nama: nama(b) + (kembar ? ", " + pdT_(b.style || b.artikel) : ""), n: n[i] || 0, c: c[i] || 0 };
  }).filter(function (w) { return w.n > 0 || w.c > 0; });
}
/** Jenis cacat Jahit dari master, ditambah yang angkanya terlanjur diisi untuk warna ini; "Lainnya" selalu paling bawah. */
function pdQcJenis_(m, i) {
  const p = FP_QC.master && FP_QC.master.jenisCacatPerTahap, a = ((p && p.Jahit) || []).map(pdT_).filter(function (j) { return j && !/^lain(nya)?$/i.test(j); });
  Object.keys(m.isi).forEach(function (k) { const j = k.split("|"); if (j[0] === "c" && Number(j[1]) === i && parseInt(m.isi[k], 10) > 0 && j.slice(2).join("|") !== FP_LAIN) a.push(j.slice(2).join("|")); });
  return pdUnik_(a).concat(FP_LAIN);
}
function pdQcHtml_(m) {
  return '<div id="pd-qc"><span class="fp-tnj">Ada jahitan yang tadi dibetulkan?</span><p class="fp-pet">Boleh dilewati kalau belum diperiksa.</p><div class="pd-seg fp-bsr">' + [["0", "Tidak ada"], ["1", "Ada"]].map(function (x) {
    return '<button aria-pressed="' + (m.ada === (x[0] === "1")) + '" data-pd="setorAda" data-v="' + x[0] + '" type="button">' + x[1] + '</button>';
  }).join("") + '</div></div>' + (m.ada === true ? '<div id="pd-cct">' + pdQcIsi_(m) + '</div>' : "");
}
function pdQcIsi_(m) {
  const w = pdQcWarna_(m); if (!w.length) return '<p class="pd-cttn pd-kotak">Isi dulu jumlah yang disetor di atas.</p>';
  const W = w.filter(function (x) { return x.i === m.w; })[0] || w[0], muat = !FP_QC.master && FP_QC.jalan; m.w = W.i;
  return '<div class="pd-wr"><div class="pd-wrk pd-wrc"><b>Yang dibetulkan</b>' + (w.length > 1 ? '<div class="pd-pw">' + w.map(function (x) {
    return '<button aria-pressed="' + (x.i === W.i) + '" data-pd="setorWarna" data-v="' + x.i + '" type="button">' + pdE_(x.nama) + '<i class="pd-num" data-pd-cw="' + x.i + '"></i></button>';
  }).join("") + '</div>' : "") + '</div>' + (muat ? spMuatHtml_("Memuat jenis cacat...") : '<div class="pd-cjs">' + pdQcJenis_(m, W.i).map(function (j, n) {
    const k = "c|" + W.i + "|" + j, nama = j === FP_LAIN ? "Lainnya" : j;
    return '<label class="pd-cj"><span>' + pdE_(nama) + '</span><input aria-label="' + pdE_(nama + ", " + W.nama) + '" autocomplete="off" data-pd-qty="' + pdE_(k) + '" enterkeyhint="next" id="pd-c-' + W.i + '-' + n + '" inputmode="numeric" maxlength="5" placeholder="0" type="text" value="' + pdE_(m.isi[k]) + '"></label>';
  }).join("") + '</div>') + '<div class="pd-cln" id="pd-cln" hidden>' + pdIsian_("pd-lain", "Cacat apa?", m["lain_" + W.i], "lain_" + W.i, 'type="text" maxlength="60"') + '</div>' +
    '<p class="pd-cttn">' + (FP_QC.galat && !FP_QC.master ? "Daftar jenis cacat gagal dimuat. Tulis saja di Lainnya. " : "") + 'Yang masih dibetulkan jangan ikut disetor dulu.</p></div>';
}
/** Angka di tombol warna, isian "Cacat apa?", dan baris kuning di kaki; daftar warnanya digambar ulang hanya kalau warnanya berubah. */
function pdQcHitung_(m) {
  const kt = document.getElementById("pd-cct"), w = m.ada === true && pdQcTanya_(m) ? pdQcWarna_(m) : [], n = w.reduce(function (t, x) { return t + x.c; }, 0), s = document.getElementById("pd-tot-c");
  if (s) s.textContent = n ? pdN_(n) + " sempat dibetulkan" : "";
  if (!kt) return;
  const sidik = w.map(function (x) { return x.i; }).join(",");
  if (kt.getAttribute("data-w") !== sidik && !kt.contains(document.activeElement)) { if (kt.hasAttribute("data-w")) kt.innerHTML = pdQcIsi_(m); kt.setAttribute("data-w", sidik); }
  kt.querySelectorAll("[data-pd-cw]").forEach(function (b) { const x = w.filter(function (y) { return String(y.i) === b.getAttribute("data-pd-cw"); })[0]; b.textContent = x && x.c ? " " + pdN_(x.c) : ""; });
  const l = document.getElementById("pd-cln"); if (l) l.hidden = !(parseInt(m.isi["c|" + m.w + "|" + FP_LAIN], 10) > 0);
}
/** Yang menahan penyimpanan -> { t: pesannya, i: warna yang dimaksud }; null = boleh. */
function pdQcSalah_(m) {
  if (m.ada !== true) return null;
  const w = pdQcWarna_(m), lebih = w.filter(function (x) { return x.c > x.n; })[0], tanpa = w.filter(function (x) { return parseInt(m.isi["c|" + x.i + "|" + FP_LAIN], 10) > 0 && !pdT_(m["lain_" + x.i]); })[0];
  if (!w.some(function (x) { return x.c > 0; })) return { t: "Isi berapa pcs yang dibetulkan, atau pilih Tidak ada." };
  if (lebih) return { i: lebih.i, t: lebih.nama + ": dibetulkan " + pdN_(lebih.c) + ", padahal " + (lebih.n ? "yang disetor " + pdN_(lebih.n) : "tidak ada yang disetor") + "." };
  return tanpa ? { i: tanpa.i, t: (w.length > 1 ? tanpa.nama + ": tulis" : "Tulis") + " dulu cacat apa yang di Lainnya." } : null;
}
function pdQcCacat_(m, i) {
  return Object.keys(m.isi).map(function (k) { const a = k.split("|"), j = a.slice(2).join("|"); return a[0] === "c" && Number(a[1]) === i ? { jenisCacat: j === FP_LAIN ? pdT_(m["lain_" + i]) : j, qty: parseInt(m.isi[k], 10) || 0 } : null; }).filter(function (c) { return c && c.qty > 0; });
}
/* ---------- Potongan dikembalikan: bisa dijahit lagi? (keputusan Femri 22 Des 2026, opsi A) ----------
 * Wajib dijawab dan tanpa jawaban bawaan: "Tidak bisa" ikut kiriman setoran (tidakJadi) dan ditulis server jadi barang tidak jadi (BTJ) bersama
 * setorannya (setoran-tidak-jadi.js, gs @539), jadi potongannya tidak ditawarkan lagi di Bagi ke Line. m.dj: null = belum dijawab, "1" bisa, "0" tidak.
 * Sebabnya = ALASAN_BTJ di server (btj.js) tanpa "Cacat jahit": potongannya belum dijahit. */
const PD_TJ_SEBAB = ["Bahan kurang", "Salah potong", "Hilang", "Cacat kain", "Noda", "Sobek atau berlubang", "Lainnya"];
function pdTjHtml_(m) {
  const h = '<div id="pd-dj"><span class="fp-tnj">Potongannya bisa dijahit lagi?</span><p class="fp-pet">Kalau hanya sebagian yang bisa, simpan dua kali: yang bisa dulu, lalu yang tidak.</p><div class="pd-seg fp-bsr">' +
    [["1", "Bisa", "dibagi lagi ke line"], ["0", "Tidak bisa", "jadi barang tidak jadi"]].map(function (x) {
      return '<button aria-pressed="' + (m.dj === x[0]) + '" data-pd="setorTj" data-v="' + x[0] + '" type="button">' + x[1] + '<small>' + x[2] + '</small></button>';
    }).join("") + '</div>' + (m.dj === "1" ? '<p class="pd-lun pd-ket">Potongannya kembali ke Bagi ke Line dan bisa dibagikan lagi ke line mana pun.</p>' : "") + '</div>';
  if (m.dj !== "0") return h;
  return h + '<div class="pd-wr" id="pd-djt"><div class="pd-wrk pd-wrc"><b>Kenapa tidak bisa dijahit?</b></div><div class="pd-djs">' + PD_TJ_SEBAB.map(function (x) {
    return '<button aria-pressed="' + (m.djSebab === x) + '" data-pd="setorTjSebab" data-v="' + pdE_(x) + '" type="button">' + pdE_(x) + '</button>';
  }).join("") + '</div>' + pdIsian_("pd-djk", m.djSebab === "Lainnya" ? "Keterangan" : "Keterangan (boleh kosong)", m.djKet, "djKet", 'type="text" maxlength="120" placeholder="mis. lengan kiri tidak ada"') +
    '<p class="pd-cttn">Ikut tercetak di surat jalan, jadi tulis yang bisa dibaca klien.</p></div>' +
    '<div class="pd-djr" id="pd-djr"><b><span class="pd-num" id="pd-djn">0</span> pcs dicatat sebagai barang tidak jadi (BTJ).</b>Tidak ditawarkan lagi di Bagi ke Line, ikut surat jalan berikutnya di kolom BTJ, dan tidak ditagih.</div>';
}
/** Yang menahan penyimpanan -> { t: pesannya, ke: bagian yang dimaksud }; null = boleh. */
function pdTjSalah_(m) {
  if (m.dj !== "1" && m.dj !== "0") return { t: "Jawab dulu: potongannya bisa dijahit lagi?", ke: "pd-dj" };
  if (m.dj === "0" && !m.djSebab) return { t: "Pilih kenapa tidak bisa dijahit.", ke: "pd-djt" };
  return m.dj === "0" && m.djSebab === "Lainnya" && pdT_(m.djKet).length < 4 ? { t: "Tulis keterangannya: ikut tercetak di surat jalan.", ke: "pd-djt" } : null;
}
/** Sebab dari server, "Bahan kurang (lengan kiri tidak ada)", untuk di tengah kalimat. pisah = pengganti kurungnya, kosong = kurungnya tetap. */
function pdTjSebab_(t, pisah) { const a = pdT_(t).replace(/^[A-Z](?=[a-z])/, function (x) { return x.toLowerCase(); }); return pisah ? a.replace(/ \((.*)\)$/, function (_, x) { return pisah + x; }) : a; }
/** Satu baris "7 pcs tidak jadi" di langkah Bagi ke line. x = isi `tidakJadi` di getRantaiLinePO. */
function pdTjBaris_(x) {
  const n = Number(x.jumlah) || 0, k = Number(x.terkirim) || 0, line = pdT_(x.namaLine), siapa = line ? "dikembalikan " + (/^line\s/i.test(line) ? "" : "Line ") + line : "dikembalikan line";
  return pdKb_(pdN_(n) + " pcs tidak jadi", pdE_(siapa + ", " + pdTjSebab_(x.alasan, ": ")) + ". " + (k >= n ? "Sudah ikut surat jalan." : k > 0 ? pdN_(k) + " pcs sudah ikut surat jalan." : "Ikut surat jalan di kolom BTJ."));
}
function pdSusulApa_(m) { return m.kiriman && m.kiriman.tidakJadi ? "Barang tidak jadi" : "QC Jahit"; }
/** Total, "N dari M pcs" per warna, dan tanda merah di kotak yang melebihi sisa -- tanpa menggambar ulang kotaknya. */
function pdSetorHitung_() {
  const m = PD_ML, el = document.getElementById("pd-ml"); if (!m || m.j !== "setor" || !m.data || !el) return { total: 0, lebih: [] };
  const per = {}, lebih = []; let total = 0;
  pdSetorKotak_(m).forEach(function (k) {
    const v = parseInt(m.isi[k.kunci], 10) || 0, P = per[k.i] = per[k.i] || { n: 0, sisa: 0 };
    P.n += v; P.sisa += k.sisa; total += v;
    if (v > k.sisa) lebih.push(pdT_(m.data.baris[k.i].warna) + " " + k.size + " lebih " + (v - k.sisa));
  });
  const t = document.getElementById("pd-tot"); if (t) t.textContent = pdN_(total);
  pdQcHitung_(m);
  const dn = document.getElementById("pd-djn"), dk = document.getElementById("pd-tot-c");
  if (dn) { dn.textContent = pdN_(total); if (dk) dk.textContent = total ? pdN_(total) + " tidak jadi" : ""; }
  el.querySelectorAll("[data-pd-sub]").forEach(function (s) { const P = per[s.getAttribute("data-pd-sub")] || { n: 0, sisa: 0 }; s.textContent = pdN_(P.n) + " dari " + pdN_(P.sisa) + " pcs"; });
  el.querySelectorAll("input[data-pd-qty][data-m]").forEach(function (q) {
    const sisa = Number(q.getAttribute("data-m")), le = (parseInt(q.value, 10) || 0) - sisa, b = q.closest(".pd-ssz");
    b.classList.toggle("pd-le", le > 0); b.querySelector("span").innerHTML = le > 0 ? '<span class="pd-mrh">lebih ' + pdN_(le) + ' dari sisa</span>' : 'sisa <b class="pd-num">' + pdN_(sisa) + '</b>';
  });
  return { total: total, lebih: lebih };
}
function pdSimpanSetor_() {
  const m = PD_ML; if (!m || m.j !== "setor" || m.sibuk) return;
  if (m.susul) { if (pdSesi_()) pdSetorKirim_(m); return; }
  const d = m.data;
  if (!d || pdT_(d.idPurchaseOrder) !== m.po || pdT_(d.idLine) !== m.idLine) return pdMlPesan_("Pilih line dulu.", true);
  if (!pdBoleh_("setor")) return pdMlPesan_("Setoran ke finishing diisi bagian Sewing.", true);
  const h = pdSetorHitung_(), kembali = m.jenis === "Dikembalikan", baris = [];
  if (!h.total) return pdMlPesan_("Belum ada jumlah yang diisi.", true);
  if (h.lebih.length) return pdMlPesan_("Melebihi sisa di tangan line: " + h.lebih.join("; ") + ".", true);
  const tahan = kembali ? pdTjSalah_(m) : null;
  if (tahan) { const e = document.getElementById(tahan.ke); if (e) e.scrollIntoView({ block: "center" }); return pdMlPesan_(tahan.t, true); }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(m.tgl)) return pdMlPesan_("Isi dulu tanggal setornya.", true);
  if (kembali && !pdT_(m.oleh)) return pdMlPesan_("Isi dulu siapa yang menerima " + (m.dj === "0" ? "" : "kembali ") + "potongannya.", true);
  const qc = !kembali && m.ada !== null && pdQcTanya_(m), salah = qc ? pdQcSalah_(m) : null;
  if (salah) { if (salah.i !== undefined && salah.i !== m.w) { m.w = salah.i; pdMlGambar_(); } return pdMlPesan_(salah.t, true); }
  if (!pdSesi_()) return;
  d.baris.forEach(function (b, i) {
    const q = {}; pdSetorKotak_(m).forEach(function (k) { const v = k.i === i ? parseInt(m.isi[k.kunci], 10) || 0 : 0; if (v > 0) q[k.size] = v; });
    if (!Object.keys(q).length) return;
    const x = { brand: b.brand, artikel: b.artikel, style: b.style, warna: b.warna, sizeQty: q }, c = qc && m.ada ? pdQcCacat_(m, i) : [];
    if (c.length) x.cacat = c;
    baris.push(x);
  });
  m.kiriman = { idPermintaan: m.kunci, idPurchaseOrder: m.po, idLine: m.idLine, jenisSetoran: m.jenis, tanggalSetor: m.tgl, disetorkanOleh: pdT_(m.dari), diterimaOleh: pdT_(m.oleh), catatan: pdT_(m.cat), baris: baris };
  if (qc) m.kiriman.qc = { ada: m.ada };
  if (kembali && m.dj === "0") m.kiriman.tidakJadi = { alasan: m.djSebab, catatan: pdT_(m.djKet), qcPotong: "tanya" };   // gs >= @541; server lama mengabaikannya dan langsung menyimpan
  pdSetorKirim_(m);
}
/** Jawaban yang hilang di jalan: dikirim sekali lagi dengan ID Permintaan yang sama. Kalau yang pertama ternyata masuk, server menjawab yang sudah tercatat. */
function pdSetorDuaKali_(m) {
  const kirim = function () { return pdKirim_("simpanSetoranHasil", m.kiriman); }, sibuk = function (t) { m.sibuk = t; if (PD_ML === m) pdMlGambar_(); };
  sibuk("Menyimpan...");
  return kirim().then(function (r) { if (!r.putus) return r; sibuk("Mengirim ulang..."); return kirim(); }).then(function (r) {
    m.sibuk = "";
    if (r.putus) { r.teks = FP_PUTUS_JARING; if (!m.susul) { m.gantung = true; pdDrafSimpan_(m); } }
    return r;
  });
}
function pdSetorKirim_(m) {
  PD_SETOR = m; pdMlPesan_("");
  pdSetorDuaKali_(m).then(function (r) {
    if (r.h) return pdSetorBeres_(m, r.h);
    pdMlGagal_(m, m.susul ? pdSusulApa_(m) + " belum tercatat" : "Setoran belum tersimpan", r.teks);
    if (PD_ML === m && r.jawab && r.jawab.tanyaQcPotong) pdTanyaQcPotong_(m, r.jawab.tanyaQcPotong);
  });
}
/**
 * "Potongan yang sama?" (Femri 23 Des 2026, butuh gs >= @541): kebalikan qcTanyaTidakJadi_. Cacatnya sudah dicatat cutting di QC Potong dan hasil potongnya
 * sudah dikurangi, lalu line mengembalikan potongannya dan menjawab "Tidak bisa". Kalau itu potongan yang sama, tidak dicatat tidak jadi lagi. Server
 * bertanya sebelum menulis apa pun; jawabannya dikirim dengan isian dan ID Permintaan yang sama. Form setorannya tetap terbuka di belakang kartu ini.
 * t = { pcs, sisa: selebihnya, catatan: [{ tanggal, warna, jumlah, size, cacat }] }.
 */
function pdTanyaQcPotong_(m, t) {
  const pcs = Number(t.pcs) || 0, sisa = Number(t.sisa) || 0, semua = pdN_(pcs + sisa), n = pdNamaPO_(pdPO_(m.po), m.po);
  let jawab = "";
  const el = rjdKartu_({ id: "pd-tj-kartu", judul: "Potongan yang sama?", utama: true, tombol: "Simpan", tidak: "Kembali ke form", diLuar: function (x) { pdMlGagal_(m, "Setoran belum tersimpan", x); },
    siapa: "<b>" + pdE_(n.nama) + "</b> &#183; " + pdE_(pdT_((m.data || {}).namaLine) || m.idLine) + "<br>" + pdE_(m.po),
    ket: "Cacatnya sudah dicatat di QC Potong, dan hasil potongnya sudah dikurangi:",
    periksa: function () { return jawab ? "" : "Jawab dulu: potongan yang sama atau bukan?"; },
    kirim: function () {
      m.kiriman.tidakJadi.qcPotong = jawab;
      return pdSetorDuaKali_(m).then(function (r) {
        if (r.h) { pdSetorBeres_(m, r.h); return true; }
        if (PD_ML === m) pdMlGambar_();   // form di belakangnya hidup lagi
        if (document.getElementById("rjd-sesi-habis")) rjdMlTutup_();   // lapisan "login ulang" ada di bawah kartu ini
        return r.teks;
      });
    } });
  qcTjKotak_(el, (t.catatan || []).map(function (x) {
    return "<b>" + pdN_(x.jumlah) + " pcs</b> (" + fpKmsSizeTeks_(x.size || {}) + ")" + (pdT_(x.warna) ? ", " + pdE_(x.warna) : "") + (pdTgl_(x.tanggal) ? ", " + pdTgl_(x.tanggal) : "") + (pdT_(x.cacat) ? "<br>" + pdE_(x.cacat) : "");
  }), sisa ? "Dari " + semua + " pcs yang tidak bisa dijahit, " + pdN_(pcs) + " pcs potongan itu juga?" : semua + " pcs yang tidak bisa dijahit sekarang potongan itu juga?",
    sisa ? pdN_(sisa) + " pcs saja yang dicatat tidak jadi" : "tidak dihitung dua kali", semua + " pcs dicatat tidak jadi", function (j) { jawab = j; });
}
/** Nasib potongan yang dikembalikan, untuk kabarnya. tj = jawaban server; tj.qcPotong = pcs yang sudah dikurangi lewat QC Potong, jadi tidak jadi BTJ. */
function pdTjNasib_(tj, total) {
  const n = Number((tj || {}).pcs) || 0, qp = Number((tj || {}).qcPotong) || 0; if (!n && !qp) return " (belum dijahit)";
  const sebab = " (" + pdTjSebab_(tj.alasan, ", ") + ")";
  if (!qp) return ", tidak bisa dijahit: dicatat sebagai barang tidak jadi" + sebab;
  return ", tidak bisa dijahit" + sebab + ": " + (n ? pdN_(n) + " pcs dicatat sebagai barang tidak jadi, " : "") + (qp < Number(total) ? pdN_(qp) + " pcs sudah dikurangi lewat QC Potong" : "sudah dikurangi lewat QC Potong, jadi tidak dicatat dua kali");
}
function pdSetorBeres_(m, h) {
  const kembali = m.jenis === "Dikembalikan", mintaTj = m.kiriman.tidakJadi, tj = h.tidakJadi, minta = m.kiriman.qc || mintaTj, q = mintaTj ? tj : h.qc, apa = pdSusulApa_(m);   // satu setoran hanya bisa punya salah satunya
  try { sessionStorage.removeItem(pdDrafKunci_(m)); } catch (e) { /* mode privat */ }
  m.gantung = false;
  const kurang = minta && !h.beda && !h.dibatalkan && (!q || q.galat || q.belum > 0);
  if (PD_ML === m && !kurang) pdMlTutup_();
  if (!kurang) m.susul = null;
  spSesudahTulis_("setoran"); pdSesudah_(PD_TURUNAN.setor);
  const pb = h.pembalikDistribusi, kerja = pdN_(h.totalQty) + " pcs " + (kembali ? "dikembalikan" : "disetor") + " oleh " + pdT_(h.namaLine) + (kembali ? pdTjNasib_(tj, h.totalQty) : "") + ".";
  if (pb && (pb.galat || pb.ditulis === 0)) {   // pengembaliannya tercatat, pengurang jatahnya tidak: angka sisa SENGAJA tidak disebut
    pdKabarTetap_("Tercatat, tapi jatah line belum berkurang", kerja + " Baris pembalik di SD Distribusi Potongan gagal ditulis" + (pb.galat ? ": " + pdT_(pb.galat) : "") + ". Sampai itu dijalankan susulan, Bagi ke Line akan berkata potongan ini masih di tangan line. " +
      "Minta admin menjalankan jalankanSemuaPembalikSetoranTertunda() dari editor Apps Script (distribusi-potongan.gs).");
    if (!kurang) return;
  }
  if (h.dibatalkan) { pdKabarTetap_("Setoran ini sudah dibatalkan", "Kiriman ini pernah tersimpan (" + pdN_(h.totalQty) + " pcs), lalu dibatalkan. Tidak ada yang dicatat lagi. Kalau barangnya memang disetor, buka kartu setoran sekali lagi dan isi dari awal."); return; }
  if (h.beda) { pdKabarTetap_("Yang tersimpan kiriman pertama", kerja + (kembali ? " Yang diubah sesudah itu tidak ikut. Kalau yang benar isian yang baru," : " Angka yang diubah sesudah itu tidak ikut. Kalau yang benar angka yang baru,") + " batalkan dulu setoran ini di Setoran yang tercatat, lalu catat lagi."); return; }
  if (kurang) {
    if (!q) { m.susul = null; if (PD_ML === m) pdMlTutup_(); pdKabarTetap_(apa + " belum tercatat", kerja + (mintaTj ? " Pengembaliannya tersimpan, tapi barang tidak jadinya" : " Setorannya tersimpan, tapi QC Jahit-nya") + " tidak ikut karena servernya belum mengenalnya. Kabari admin."); return; }
    m.susul = kerja + (mintaTj ? " Barang tidak jadinya belum tercatat, jadi potongannya masih ditawarkan di Bagi ke Line" : " QC Jahit-nya belum tercatat") + (q.galat ? ": " + pdT_(q.galat) : "."); m.pesan = null;
    if (PD_ML === m) pdMlGambar_(true); else pdKabarTetap_(apa + " belum tercatat", m.susul + " Buka lagi kartu setorannya untuk mencoba lagi.");
    return;
  }
  if (mintaTj && tj.peringatan) { pdKabarTetap_("Tersimpan, QC Potong tidak diperiksa", kerja + " " + pdT_(tj.peringatan) + " Kalau cacatnya memang sudah dicatat di sana, batalkan setoran ini di Setoran yang tercatat, lalu catat lagi."); return; }
  const teks = kerja + " Sisa di tangan line: " + pdN_(h.sisaDiTangan) + " pcs." + (mintaTj ? (tj.pcs > 0 || tj.qcPotong > 0 ? "" : " Catatan barang tidak jadinya sudah dibatalkan, jadi potongannya ada di Bagi ke Line.") : minta ? " QC Jahit ikut tercatat: " + (q.dibetulkan > 0 ? pdN_(q.dibetulkan) + " sempat dibetulkan." : "tanpa cacat.") : "") + (h.kembar ? " Sudah tersimpan sebelumnya, tidak dicatat dua kali." : "");
  pdKabar_(teks);
  if (!kembali) pdSetorLapor_(m, teks);
}
/**
 * Sesudah setoran jadi baju tersimpan: proses yang laporan hariannya belum sebanyak yang disetor (Femri 28 Des 2026; gs kurang-lapor.js), supaya diisi hari itu
 * selagi masih ingat. Setorannya sendiri sudah selesai: kabarnya tetap keluar seketika, dan gagal memeriksa tidak boleh terbaca sebagai setoran gagal.
 * Orang yang sudah membuka kartu lain atau sedang mengetik tidak disela: cukup satu kalimat.
 */
function pdSetorLapor_(m, teks) {
  const kunci = {}, barang = m.kiriman.baris.filter(function (b) { const k = pdT_(b.artikel) + "|" + pdT_(b.style); return kunci[k] ? false : (kunci[k] = true); }).map(function (b) { return { brand: b.brand, artikel: b.artikel, style: b.style }; });
  const kabar = function (t) { if (!PD_ML) pdKabar_(teks + " " + t); };   // disambung: sisa di tangan line belum tentu sempat terbaca
  pdBaca_("getKurangLaporPO", { payload: { po: m.po, idLine: m.idLine, barang: barang } }).then(function (d) {
    if (d.subkon) return;
    if (d.putus || !(d.barang || []).length && !(d.tanpaResep || []).length) { kabar("Laporan hariannya tidak bisa diperiksa."); return; }
    const n = d.barang.reduce(function (t, b) { return t + b.pr.length; }, 0), resep = d.tanpaResep.length ? "Pecah proses " + d.tanpaResep.map(pdT_).join(", ") + " belum diisi, jadi laporannya tidak bisa diperiksa." : "";
    if (!n) { kabar(resep || "Laporan harian " + pdT_(d.line) + " untuk barang ini sudah lengkap."); return; }
    const f = document.activeElement;
    if (PD_ML || document.querySelector("dialog[open]") || (f && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName))) { pdKabar_("Laporan harian " + pdT_(d.line) + " belum lengkap: " + n + " proses. Daftarnya di Laporan Harian, Kurang lapor."); return; }
    pdMlBuka_({ j: "lapor", po: m.po, d: d, resep: resep });
  }, function () { kabar("Laporan hariannya belum bisa diperiksa sekarang."); });
}
function pdKartuLapor_(m) {
  const d = m.d, t = typeof rjdCariAmbil_ === "function" && rjdCariAmbil_("laporan-kurang"), dan = function (a) { return a.length > 1 ? a.slice(0, -1).join(", ") + " dan " + a[a.length - 1] : a[0]; };
  return { judul: "Laporan harian belum lengkap", siapa: pdE_(d.line) + " &#183; " + pdE_(m.po), bd: "pd-rt",
    isi: '<p class="pd-cttn">Setorannya sudah tersimpan. Minta line melengkapi laporannya hari ini juga.' + (d.simpro ? "" : " Yang terbaca laporan sampai " + pdE_(pdTgl_(d.akhir)) + ", jadi yang sudah diisi sesudah itu belum terlihat di sini.") + '</p>' +
      d.barang.filter(function (b) { return b.pr.length; }).map(function (b) {
        return pdGrup_(pdE_(b.nm), pdN_(b.pr.length) + " dari " + pdN_(b.np) + " proses, disetor " + pdN_(b.total) + " pcs", b.pr.map(function (p) {
          return '<div class="pd-tc pd-kl"><div><div class="pd-nm">' + pdE_(p[0]) + '</div><div class="pd-kt">' + (p[4].length ? "Biasanya " + pdE_(dan(p[4].map(function (o) { return o[0]; }))) : "Belum ada yang melaporkan") + '</div>' +
            (p[2] > 0 && !d.simpro ? '<div class="pd-kt"><span class="pd-kun">' + (p[2] < p[1] ? pdN_(p[2]) + " pcs di antaranya sudah terlewat" : "Sudah terlewat") + '</span></div>' : "") + '</div><b class="pd-num">' + pdN_(p[1]) + ' <small>pcs</small></b></div>';
        }).join(""));
      }).join("") + (m.resep ? '<p class="pd-cttn">' + pdE_(m.resep) + '</p>' : ""),
    kaki: (t && rjdCariBoleh_(t, rjdCariPeran_()) ? pdTombol_("Buka Kurang lapor", "keLapor", "") : "") + pdTombol_("Mengerti", "tutup", "", "pd-ut") };
}
PD_KARTU.lapor = pdKartuLapor_;

/* ---------- setoran yang tercatat ---------- */

function pdTercatat_(po, dari) { const m = { j: "tercatat", po: po, dari: dari || null, daftar: null, galat: "" }; pdMlBuka_(m); pdTercatatMuat_(m); }
function pdTercatatMuat_(m) {
  const urut = spMuatMulai_("pd_tercatat"); m.galat = "";
  pdBaca_("getRiwayatSetoran", { opsi: { idPurchaseOrder: m.po, batas: 60 } }).then(function (d) {
    if (spMuatBasi_("pd_tercatat", urut) || PD_ML !== m) return false;
    m.daftar = (d.daftar || []).filter(function (k) { return pdT_(k.idPurchaseOrder) === m.po; }); return true;   // saringan PO di server memakai "mengandung"
  }).catch(function (e) {
    if (spMuatBasi_("pd_tercatat", urut) || PD_ML !== m) return false;
    m.galat = spPesanGalat_(e, "Setoran yang tercatat"); return true;
  }).then(function (kini) { if (kini) pdMlGambar_(); });
}
/** Aturan yang sama dengan server: jadi-baju yang sudah diterima finishing terkunci; pengembalian masih bisa (lahir berstatus Diterima, @354). */
function pdBisaBatal_(k) {
  if (k.status === "Dibatalkan" || !(Number(k.total) > 0) || /-KOR/.test(pdT_(k.idSetoran))) return false;
  return (k.jenisSetoran === "Dikembalikan" || (k.status !== "Diterima" && k.status !== "Ada Selisih")) && pdBoleh_("setor") && spBolehBatalRiwayat_("setoran", k);
}
function pdKartuTercatat_(m) {
  const n = pdNamaPO_(pdPO_(m.po), m.po), a = m.daftar, sah = (a || []).filter(function (k) { return k.status !== "Dibatalkan" && k.jenisSetoran !== "Dikembalikan"; });
  return { judul: "Setoran yang tercatat", siapa: pdE_(n.nama) + ' &#183; ' + pdE_(m.po) + (a ? ", " + pdN_(sah.reduce(function (t, k) { return t + (Number(k.total) || 0); }, 0)) + " pcs jadi baju" : ""), bd: "pd-rt",
    isi: m.galat ? pdUlangHtml_(m.galat, "ulangTercatat", "") : !a ? spMuatHtml_("Memuat setoran...") : !a.length ? pdKosong_("Belum ada setoran", "Order ini belum punya setoran yang tercatat.") : a.map(function (k) {
      const batal = k.status === "Dibatalkan", kor = /-KOR/.test(pdT_(k.idSetoran)), st = batal ? "dibatalkan" : kor ? (pdT_(k.idKoreksi) ? "koreksi data" : "koreksi penerimaan") : k.jenisSetoran === "Dikembalikan" ? (k.tidakJadi ? "dikembalikan, tidak jadi: " + pdE_(pdTjSebab_(k.tidakJadi)) + (k.qcPotong > 0 ? ", " + (k.qcPotong < k.total ? pdN_(k.qcPotong) + " pcs " : "") + "sudah dikurangi lewat QC Potong" : "") : "dikembalikan, belum dijahit") : k.status === "Diterima" ? "sudah diterima" : k.status === "Ada Selisih" ? "diterima dengan selisih" : '<span class="pd-kun">belum diterima</span>';
      return '<div class="pd-tc' + (batal ? " pd-btl" : "") + '"><div><div class="pd-nm">' + pdE_(k.namaLine || k.idLine) + '</div><div class="pd-kt">' + pdE_([k.artikel, k.style, k.warna].filter(Boolean).join(", ")) + '</div><div class="pd-kt">' + pdE_(pdTgl_(k.tanggal)) + ", " + st + '</div></div><b class="pd-num">' + pdN_(k.total) + ' <small>pcs</small></b>' +
        (pdBisaBatal_(k) ? pdTombol_("Batalkan", "batalSetor", k.idSetoran, "pd-kc") : (typeof kskTombol_ === "function" && kskTombol_(k)) || "<span></span>") + '</div>';   // 22 Des 2026: Koreksi, simpro-koreksi-setoran.js
    }).join("") + (a.length >= 60 ? '<p class="pd-cttn">Yang tampil 60 setoran terakhir. Selebihnya ada di Riwayat.</p>' : "") + '<p class="pd-cttn">Setoran jadi baju yang sudah diterima finishing tidak bisa dibatalkan dari sini' + (typeof kskBoleh_ === "function" && kskBoleh_() ? ". Kalau angka, line, atau tanggalnya salah, pakai Koreksi." : ".") + '</p>',
    kaki: m.dari ? pdTombol_("Kembali ke form", "balik", "", "pd-ut") : "" };
}
function pdBatalSetor_(id) {
  const m = PD_ML, k = ((m && m.daftar) || []).filter(function (x) { return pdT_(x.idSetoran) === id; })[0];
  if (!k || !pdBisaBatal_(k) || !pdSesi_()) return;
  rjdKartu_({ id: "pd-batal", judul: "Batalkan catatan", siapa: "<b>" + pdE_(id) + "</b> &#183; " + pdE_(k.namaLine) + ", " + pdE_(k.warna) + ", " + pdN_(k.total) + " pcs", ket: "Barisnya tidak dihapus: ditandai batal dan tidak ikut dihitung, supaya jelas pernah ada kesalahan.",
    isian: [{ nama: "alasan", label: "Alasan pembatalan", maks: 300 }], tombol: "Batalkan setoran", bahaya: true, diLuar: function (t) { if (t) pdKabarTetap_("Belum dibatalkan", t); },
    kirim: function (n) {
      return pdKirim_("batalkanSetoran", { idSetoran: id, alasan: pdT_(n.alasan) }).then(function (r) {
        if (PD_ML === m) pdTercatatMuat_(m);
        if (!r.h) return r.putus ? "Jawaban server tidak sampai, jadi belum pasti dibatalkan. Daftar di belakang sedang dimuat ulang: lihat statusnya di sana." : r.teks;
        spSesudahTulis_("setoran"); pdSesudah_(PD_TURUNAN.setor); pdKabar_("Setoran " + id + " dibatalkan." + (Number(r.h.qcDibalik) > 0 ? " QC Jahit-nya ikut dibatalkan." : "") + (Number(r.h.btjDibatalkan) > 0 ? " Barang tidak jadinya ikut dibatalkan." : ""));
        return true;
      });
    } });
}

/* ============================================================
 * RANGKA HALAMAN DAN SAMBUNGANNYA
 * ============================================================ */

/** Angka di tab hanya muncul kalau semua daftarnya sudah tiba: angka yang masih bertambah dibaca orang sebagai angka final. */
function pdAngkaTab_(t) {
  if (!PD_S.siap) return "";
  if (t === "pdkerja") { const a = pdJenis_(); return a.length && a.every(function (j) { return pdData_(j.sumber).jam; }) ? pdN_(a.reduce(function (n, j) { return n + pdBarisJ_(j).length; }, 0)) : ""; }
  if (t === "pdorder") return (window.SP_DAFTAR_PO || []).length ? pdN_(window.SP_DAFTAR_PO.length) : "";
  return "";
}
/** Dipanggil spRenderFase_ tiap ganti tab: tiga tab, jejak pulang, kotak cari, dan kelas body. */
function pdRenderTab_(w) {
  const kini = window.SP_TAB;
  if (kini !== PD_S.tabKini) { if (PD_S.siap && PD_TAB[PD_S.tabKini] && !PD_TAB[kini]) PD_S.asal = PD_S.tabKini; PD_S.tabKini = kini; }
  const aktif = PD_TAB[kini] ? kini : "pdmenu";   // subtab lama = anak Semua menu
  w.innerHTML = Object.keys(PD_TAB).filter(function (t) { return !window.SP_LIHAT_SAJA || t === "pdorder"; }).map(function (t) {
    return '<button class="sp-tab' + (t === aktif ? " active" : "") + '" aria-pressed="' + (t === aktif) + '" data-tab="' + t + '" onclick="spSwitchTab(\'' + t + '\')" type="button">' + PD_TAB[t] + '<span class="pd-n">' + pdAngkaTab_(t) + '</span></button>';
  }).join("");
  document.body.classList.toggle("pd-mode", !!PD_TAB[kini]);
  document.body.classList.add("pd-ada");
  pdAlat_(); pdJejak_(); pdTombolSegar_(); pdTandaiBilah_();
  if (typeof hbTab_ === "function") hbTab_(kini);
}
function pdTulisTab_() { document.querySelectorAll("#sp-tabs .sp-tab[data-tab]").forEach(function (b) { const s = b.querySelector(".pd-n"), n = pdAngkaTab_(b.getAttribute("data-tab")); if (s && s.textContent !== n) s.textContent = n; }); }

/** Kotak cari, saringan bagian, dan "+ Catat" (laptop). Digambar ulang hanya kalau susunannya berubah, supaya ketikan tidak terputus. */
function pdAlat_() {
  const tabs = document.getElementById("sp-tabs"); if (!tabs) return;
  let el = document.getElementById("pd-alat");
  if (!el) { el = document.createElement("div"); el.id = "pd-alat"; tabs.parentNode.insertBefore(el, tabs.nextSibling); }
  const t = window.SP_TAB, L = pdLebar_(), cari = PD_S.siap && (t === "pdkerja" || (t === "pdorder" && (L || !PD_S.order)));
  const b = cari && t === "pdkerja" ? pdBagianNama_(pdBagianPilih_()) : "", catat = cari && L ? pdTombolCatat_() : "", cap = [t, L, cari, b, !!catat].join("|");
  if (el.__cap === cap) return;
  el.__cap = cap;
  const ph = t === "pdorder" ? "Cari order, klien, atau artikel" : L ? "Cari order atau line" : "Cari order";
  el.innerHTML = cari ? '<div class="pd-cari">' + pdIkon_("cari", 16) + '<input id="pd-cari" type="search" aria-label="' + ph + '" placeholder="' + ph + '" autocomplete="off" enterkeyhint="search" data-pd-isi="cari" value="' + pdE_(PD_S.cari[t]) + '"></div>' +
    (b ? '<button class="pd-pil" data-pd="bagian" type="button">' + pdIkon_("saring", 16) + b + pdIkon_("bawah", 14) + '</button>' : "") + catat : "";
}
/** Di subtab lama: jalan pulang ke tab asalnya, dan nama tempatnya. */
function pdJejak_() {
  const nav = document.getElementById("sp-navwrap") || document.getElementById("sp-tabs"); if (!nav) return;
  let el = document.getElementById("pd-jejak");
  if (!el) { el = document.createElement("div"); el.id = "pd-jejak"; nav.parentNode.insertBefore(el, nav.nextSibling); }
  const t = window.SP_TAB;
  if (PD_TAB[t] || !t) { el.innerHTML = ""; return; }
  const f = SP_FASE_PETA.filter(function (x) { return x[0] === window.SP_FASE; })[0], s = f && f[2].filter(function (x) { return x[0] === t; })[0];
  el.innerHTML = '<button class="pd-bal" onclick="spSwitchTab(\'' + PD_S.asal + '\')" type="button">' + pdIkon_("kiri", 18) + PD_TAB[PD_S.asal] + '</button><span>' + (f ? pdE_(f[1]) + (s && s[1] !== f[1] ? ' &#183; ' + pdE_(spNamaSub_(s)) : "") : "") + '</span>';
}
function pdTombolSegar_() {
  const k = document.querySelector(".db-header .db-nav-actions"); if (!k || document.getElementById("pd-segar")) return;
  const b = document.createElement("button");
  b.id = "pd-segar"; b.className = "db-nav-icon-btn"; b.type = "button"; b.title = "Muat ulang data"; b.setAttribute("aria-label", "Muat ulang data"); b.setAttribute("data-pd", "segar"); b.innerHTML = pdIkon_("segar", 16, 2.5);
  k.insertBefore(b, k.querySelector(":scope > details.rjd-menu"));
}
/** Panel ketiga tab dibuat di sini, jadi template Blogger tidak perlu ditempel ulang. */
function pdPanel_(t) {
  if (!PD_TAB[t] || pdPanelEl_(t)) return;
  const tetangga = document.getElementById("sp-panel-orderan"); if (!tetangga) return;
  const p = document.createElement("div"); p.id = "sp-panel-" + t; p.className = "hidden pd-panel";
  tetangga.parentNode.insertBefore(p, tetangga);
}
/** Dipanggil spSwitchTabInti_ untuk SEMUA tab, sesudah panelnya tampak -> true kalau tab ini milik berkas ini. */
function pdBuka_(t) {
  const lama = PD_S.terakhir; PD_S.terakhir = t;
  if (typeof hbBuka_ === "function" && hbBuka_(t)) return true;   // Daftar Selisih, Riwayat, Ringkasan QC: simpro-halaman-baca.js
  if (typeof fpBuka_ === "function" && fpBuka_(t, lama)) return true;
  if (!PD_TAB[t]) return false;
  if (!PD_S.siap) { pdTulis_(pdPanelEl_(t), spMuatHtml_("Memuat...")); return true; }   // peran belum tiba: belum tahu bagian siapa yang harus dimuat
  const umur = lama && !PD_TAB[lama] ? PD_SEGAR_LAMA_MS : PD_SEGAR_MS;
  if (t === "pdkerja") { pdMuatKerja_(false, umur); pdGambarKerja_(); }
  else if (t === "pdorder") {
    if (lama === t && PD_S.order && !pdLebar_()) { PD_S.order = ""; if (typeof HB_S === "object") HB_S.sisi = "jalan"; pdAlat_(); }   // HP: tab Order ditekan lagi saat satu order terbuka = kembali ke daftarnya
    if (PD_S.order) pdMuatTampil_(umur);
    pdGambarOrder_();
  }
  else pdGambarMenu_();
  return true;
}
/** Peran sudah diketahui (atau gagal diketahui). `tautan` = halaman dibuka lewat tautan yang sudah memilih tabnya sendiri. */
function pdMendarat_(tautan) {
  if (PD_S.siap) return;
  PD_S.siap = true; PD_S.bagian = null; PD_S.terakhir = "";   // yang dibuka sebelum ini belum memuat apa pun: di HP order dari tautan tidak boleh terbaca "tab Order ditekan lagi"
  if (tautan && window.SP_TAB !== "pdorder") { spRenderFase_(); if (typeof fpBuka_ === "function" && FP_PANEL[window.SP_TAB]) fpBuka_(window.SP_TAB); if (typeof mkTabGambar_ === "function") mkTabGambar_(window.SP_TAB); if (typeof hbBuka_ === "function") hbBuka_(window.SP_TAB); return; }   // haknya baru diketahui sekarang
  spSwitchTab(window.SP_TAB || "pdkerja");
}
/** Dari kotak Cari (RJD_CARI_TEMPAT "jalan", simpro-global.js) sesudah tab Order dibuka: true = ordernya tampil, false = daftarnya belum siap, teks = sebabnya. */
function pdBukaPO_(id, bagian) {
  if (!PD_S.siap || window.SP_TAB !== "pdorder") return false;
  const p = pdPO_(id); if (!p) return window.SP_PO_SEGAR_SELESAI ? "Order " + pdT_(id) + " tidak ada di daftar order." : false;
  if (typeof HB_S === "object") HB_S.sisi = bagian || "jalan";
  PD_AKSI.order(pdT_(p.idPurchaseOrder)); return true;
}
/** Dari kotak Cari ("Potongan diambil klien") sesudah tab Bagi ke Line dibuka. Tanpa nomor order: pilih ordernya dulu. Jawabannya sama dengan pdBukaPO_. */
function pdBukaKlien_(id) {
  if (!PD_S.siap) return false;
  if (!id) { if (pdKlien_()) pdMlBuka_({ j: "pilih", tab: "keluar", nama: "Potongan diambil klien", tahap: "Loading", cari: "" }); else spSwitchTab("keluar"); return true; }
  const p = pdPO_(id); if (!p) return window.SP_PO_SEGAR_SELESAI ? "Order " + pdT_(id) + " tidak ada di daftar order." : false;
  if (pdKlien_()) FP_PO.keluar(pdT_(p.idPurchaseOrder)); else spPilihPO(pdT_(p.idPurchaseOrder), "keluar");
  return true;
}
/** Daftar PO tiba, diperbarui, atau gagal: nama, klien, dan jumlah order ikut disegarkan. */
function pdKabarPO_() { setTimeout(function () { if (!PD_S.siap) return; pdSegarkan_(); pdMlSegar_("daftarPO"); }, 0); }   // lepas dari rantai pemanggilnya, sama
function pdSegarkan_() {
  if (!PD_S.siap) return;
  pdTulisTab_(); pdPutar_();
  const t = window.SP_TAB;
  if (t === "pdkerja") pdGambarKerja_(); else if (t === "pdorder") pdGambarOrder_(); else if (t === "pdmenu") pdGambarMenu_(); else if (typeof fpGambarPanel_ === "function") fpGambarPanel_(t);
  if (typeof mkTabGambar_ === "function") mkTabGambar_(t);
  if (t !== "pdorder" && typeof hbGambar_ === "function") hbGambar_();
  pdMlSegar_("antrean");
}
/** Ikon muat ulang berputar selama masih ada yang dimuat di tab ini. */
function pdPutar_() {
  const b = document.getElementById("pd-segar"); if (!b) return;
  const O = PD_O[PD_S.order] || {}, hb = typeof hbJalan_ === "function" ? hbJalan_() : null;
  const jalan = window.SP_TAB === "pdorder" ? !!hb || Object.keys(PD_RINCI).some(function (x) { return O[x] && O[x].jalan; }) : hb !== null ? hb : pdJenis_().some(function (j) { return pdData_(j.sumber).jalan; });
  b.firstElementChild.classList.toggle("spinning", jalan);   // kelas pemuat bersama (simpro-global.css)
}

/* ---------- klik, centang, ketikan ---------- */

const PD_AKSI = {
  jenis: function (k) { PD_S.buka = PD_S.buka === k && !pdLebar_() ? "" : k; PD_S.rinci = ""; pdGambarKerja_(); },
  rinci: function (id) { PD_S.rinci = PD_S.rinci === id ? "" : id; pdGambarKerja_(); },
  semua: function (k) { PD_S.semua[k] = true; pdGambarKerja_(); },
  menuSisi: function (v) { PD_S.sisi = v; pdGambarMenu_(); },
  menuLipat: function (k) { PD_S.lipat[k] = !PD_S.lipat[k]; pdGambarMenu_(); },
  ulang: function (s) { pdMuatSumber_(s, true); pdSegarkan_(); },
  ulangPO: function () { spMuatDaftarPO(); },
  /** Pilihan di atas daftar tab Order. */
  daftar: function (v) {
    if (!pdBolehDaftar_(v)) return;
    PD_S.daftar = v; PD_S.order = ""; if (typeof HB_S === "object") HB_S.sisi = "jalan";
    if (v === "ajuan") pdMuatSumber_("ajuan", false);
    pdAlat_(); pdGambarOrder_(); pdPutar_();
  },
  lipatDaftar: function (k) { PD_S.lipat[k] = !PD_S.lipat[k]; pdGambarOrder_(); },
  /** "PO|ID pengajuan": pengajuan yang sudah jadi order membuka ordernya; ordernya belum ada di daftar = lembar periksanya. */
  ajuanPO: function (v) { const a = v.split("|"); if (pdPO_(a[0])) PD_AKSI.order(a[0]); else PD_AKSI.proof(a.slice(1).join("|")); },
  editPO: function (po) { if (typeof dbBukaEditPO === "function") dbBukaEditPO(po); },
  ulangRinci: function (v) { const a = v.split("|"), po = a.slice(1).join("|"); pdMuatPO_(po, 0, a[0]); if (PD_ML) pdMlGambar_(); else pdGambarOrder_(); },
  ulangTercatat: function () { const m = PD_ML; pdTercatatMuat_(m); pdMlGambar_(); },
  segar: function () { if (typeof hbBasi_ === "function") { hbBasi_(); hbBuka_(window.SP_TAB); } if (window.SP_TAB === "pdorder") { if (PD_S.order) { if (PD_O[PD_S.order]) PD_O[PD_S.order].jam = 0; pdMuatPO_(PD_S.order); } else if (pdDaftarKini_() === "ajuan") pdMuatSumber_("ajuan", true); } else if (typeof hbHal_ !== "function" || !hbHal_(window.SP_TAB)) pdMuatKerja_(true); spMuatDaftarPO(); pdSegarkan_(); },
  hapusCari: function (t) { PD_S.cari[t] = ""; const i = document.getElementById("pd-cari"); if (i) i.value = ""; pdSegarkan_(); },
  bagian: function () { pdMlBuka_({ j: "bagian" }); },
  pilihBagian: function (v) {
    PD_S.bagian = v; PD_S.buka = ""; PD_S.rinci = "";
    try { localStorage.setItem(pdKunciBagian_(), v); } catch (e) { /* mode privat: berlaku sampai halaman ditutup */ }
    pdMlTutup_(); pdAlat_(); pdMuatKerja_(false); pdSegarkan_();
  },
  catat: function () { pdMlBuka_({ j: "catat" }); },
  catatKe: function (tab) {
    if (tab === "qcjahit" && pdBoleh_("setor")) tab = "setor";   // QC Jahit dicatat di kartu setoran; bagian yang tidak menyetor tetap ke form lamanya
    if (tab === "qcpot" && pdQcPotongIkut_()) tab = "cutting";   // sama: QC Potong dicatat di kartu hasil potong
    const x = [].concat.apply([], PD_CATAT.map(function (g) { return g[1]; })).filter(function (y) { return y[0] === tab; })[0]; if (!x || !pdBoleh_(tab)) return;
    if (!x[2]) { pdMlTutup_(); spSwitchTab(tab); return; }   // Terima barang bukan per order
    pdMlBuka_({ j: "pilih", tab: tab, nama: tab === "setor" ? "Setoran" : x[1], tahap: x[2], cari: "" });
  },
  pilihPO: function (po) { const m = PD_ML; if (!m || m.j !== "pilih") return; if (m.tab === "setor") { pdSetor_(po, ""); return; } pdMlTutup_(); spPilihPO(po, m.tab); },
  order: function (po) { PD_S.order = po; if (!po && typeof HB_S === "object") HB_S.sisi = "jalan"; pdAlat_(); if (po) pdMuatPO_(po); pdGambarOrder_(); pdPutar_(); if (!pdLebar_()) window.scrollTo(0, 0); },
  /** "tab|PO": buka subtab lama, dengan order itu terpilih kalau disebut. */
  ke: function (v) { const a = v.split("|"), po = a.slice(1).join("|"); pdMlTutup_(); if (po) spPilihPO(po, a[0]); else spSwitchTab(a[0]); },
  proof: function (id) {
    let i = -1; (window.OM_DAFTAR || []).forEach(function (g, n) { if (pdT_(g.idOrderRequest) === id) i = n; });
    if (i === -1) { pdKabar_("Pengajuan ini sudah tidak ada di daftar. Daftarnya dimuat ulang."); pdMuatSumber_("ajuan", true); return; }
    omBukaModalProofing(i);
  },
  cetak: function (id) { const x = pdData_("ajuan").baris.filter(function (y) { return y.id === id; })[0]; pdMlBuka_({ j: "cetak", id: id, nama: x ? x.nama + ", " + x.klien : id }); },
  terima: pdTerima_,
  selisih: function (k) { const p = pdPilihan_(k); if (p.length === 1) pdSelisih_(k, p[0].id); },
  simpanSelisih: pdSimpanSelisih_, terimaPO: pdTerimaPO_, simpanTerimaPO: pdSimpanTerimaPO_,
  selisihPO: function () {
    const m = PD_ML, p = pdBarisTfinPO_(m.po).filter(function (x) { return (m.pilih || {})[x.id]; });
    if (p.length !== 1) { pdMlPesan_("Selisih dicatat satu per satu. Centang satu saja.", true); return; }
    pdSelisih_("tfin", p[0].id);
  },
  setor: function (v) { const a = v.split("|"), id = a.pop(); pdSetor_(a.join("|"), id); },
  setorLine: function (id) { const m = PD_ML; if (!m || m.j !== "setor" || m.sibuk) return; m.idLine = id; m.pesan = null; pdSetorMuat_(m); pdMlGambar_(); },
  setorJenis: function (v) { const m = PD_ML; if (!m || m.sibuk) return; m.jenis = v; m.pesan = null; pdDrafSimpan_(m); pdMlGambar_(); },
  setorPenuh: function (i) { const m = PD_ML; pdSetorKotak_(m).forEach(function (k) { if (k.i === Number(i) && pdT_(m.isi[k.kunci]) === "") m.isi[k.kunci] = String(k.sisa); }); m.kotor = true; pdDrafSimpan_(m); pdMlGambar_(); },
  setorKosong: function () { const m = PD_ML; m.isi = {}; pdQcBersih_(m); m.pulih = 0; m.pesan = null; pdDrafSimpan_(m); pdMlGambar_(); },
  /** Ditekan sekali lagi = jawabannya dicabut: pertanyaannya boleh dilewati. */
  setorAda: function (v) {
    const m = PD_ML; if (!m || m.j !== "setor" || m.sibuk) return;
    m.ada = m.ada === (v === "1") ? null : v === "1"; m.kotor = true; m.pesan = null; if (m.ada) fpQMaster_();
    pdDrafSimpan_(m); pdMlGambar_(); const el = document.getElementById("pd-cct"); if (el) el.scrollIntoView({ block: "nearest" });
  },
  /** Ditekan sekali lagi = jawabannya dicabut, tapi menyimpan tetap menunggu jawaban. */
  setorTj: function (v) {
    const m = PD_ML; if (!m || m.j !== "setor" || m.sibuk) return;
    m.dj = m.dj === v ? null : v; m.kotor = true; m.pesan = null; pdDrafSimpan_(m); pdMlGambar_();
    const e = document.getElementById(m.dj === "0" ? "pd-djr" : "pd-dj"); if (e) e.scrollIntoView({ block: "nearest" });
  },
  setorTjSebab: function (v) { const m = PD_ML; if (!m || m.j !== "setor" || m.sibuk) return; m.djSebab = v; m.kotor = true; m.pesan = null; pdDrafSimpan_(m); pdMlGambar_(); },
  setorWarna: function (i) { const m = PD_ML; if (!m || m.j !== "setor" || m.sibuk) return; m.w = Number(i); pdMlGambar_(); },
  simpanSetor: pdSimpanSetor_,
  tercatat: function (po) { if (PD_ML && PD_ML.sibuk) return; pdTercatat_(po, PD_ML && PD_ML.j === "setor" ? PD_ML : null); },
  batalSetor: pdBatalSetor_,
  cara: function (tab) { if (PD_ML && PD_ML.sibuk) return; pdMlBuka_({ j: "cara", tab: tab, dari: PD_ML }); },
  balik: function () { const d = PD_ML && PD_ML.dari; if (!d) { pdMlTutup_(); return; } pdMlBuka_(d); if (d.j === "setor" && d.idLine && !d.data && !d.galat) pdSetorMuat_(d); },
  keLapor: function () { rjdCariKe_(rjdCariAmbil_("laporan-kurang")); },
  tutup: function () { pdMlTutup_(); }
};
document.addEventListener("click", function (ev) {
  const b = ev.target && ev.target.closest ? ev.target.closest("[data-pd]") : null;
  if (b && !b.disabled && PD_AKSI[b.getAttribute("data-pd")]) PD_AKSI[b.getAttribute("data-pd")](b.getAttribute("data-v") || "");
});
document.addEventListener("change", function (ev) {
  const t = ev.target; if (!t || !t.getAttribute) return;
  if (t.hasAttribute("data-pd-cek")) pdCentang_(t);
  else if (t.hasAttribute("data-pd-semua")) pdCentangSemua_(t);
  else if (t.hasAttribute("data-pd-cekpo") && PD_ML && PD_ML.pilih) { PD_ML.pilih[t.getAttribute("data-id")] = t.checked; t.closest(".pd-cek").classList.toggle("pd-su", t.checked); pdMlPesan_(""); }
});
document.addEventListener("input", function (ev) {
  const t = ev.target; if (!t || !t.getAttribute) return;
  const isi = t.getAttribute("data-pd-isi"), q = t.getAttribute("data-pd-qty"), m = PD_ML;
  if (isi === "cari") { PD_S.cari[window.SP_TAB] = t.value; if (window.SP_TAB === "pdkerja") pdGambarKerja_(); else pdGambarOrder_(); return; }   // laptop: order yang sedang dibaca di kanan tidak ikut berganti
  if (isi === "cariMl" && m) { m.cari = t.value; pdTulis_(document.getElementById("pd-ml-hasil"), pdPilihHasil_(m)); return; }
  if (q !== null && m && m.isi) {
    const v = t.value.replace(/\D/g, ""); if (t.value !== v) t.value = v;
    m.isi[q] = v; m.kotor = true; if (m.pesan) pdMlPesan_("");
    if (m.j === "setor") { pdSetorHitung_(); pdDrafSimpan_(m); } else { if (PD_KARTU[m.j].hitung) PD_KARTU[m.j].hitung(m); if (m.nol) { m.nol = false; pdMlGambar_(); } }
    return;
  }
  if (isi && m) { if (isi === "nama") PD_S.nama = t.value; else m[isi] = t.value; m.kotor = true; if (m.pesan) pdMlPesan_(""); if (/^(lain_|djKet$)/.test(isi)) pdDrafSimpan_(m); }
});
document.addEventListener("keydown", function (ev) {
  const t = ev.target;
  if (ev.key !== "Enter" || !PD_ML || !t || t.tagName !== "INPUT" || t.type === "checkbox" || !t.closest("#pd-ml")) return;
  const a = Array.from(document.querySelectorAll("#pd-ml input:not([type=checkbox])")).filter(function (i) { return i.getClientRects().length > 0; }), n = a[a.indexOf(t) + 1];
  ev.preventDefault(); if (n) { n.focus(); if (n.select && n.type !== "date") n.select(); } else t.blur();
});
/** Laptop: baris alat yang menempel di bawah kepala halaman baru berlatar sesudah menempel; sebelum itu latarnya tampak sebagai kotak di atas hiasan. */
window.addEventListener("scroll", function () {
  const n = document.getElementById("sp-navwrap"); if (n && document.body.classList.contains("pd-mode")) n.classList.toggle("pd-tempel", window.scrollY > 0 && n.getBoundingClientRect().top <= parseFloat(getComputedStyle(n).top) + 1);
}, { passive: true });
(function () {
  const mq = window.matchMedia("(min-width:1000px)"), f = function () { if (document.getElementById("pd-alat")) { pdAlat_(); pdSegarkan_(); } };
  if (mq.addEventListener) mq.addEventListener("change", f); else if (mq.addListener) mq.addListener(f);
})();
