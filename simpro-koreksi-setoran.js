/* ============================================================
 * KOREKSI SETORAN (22 Des 2026; Femri memilih opsi A; butuh gs yang punya rute getKoreksiSetoran dan simpanKoreksiSetoran)
 * ============================================================
 * Setoran jadi baju yang sudah diterima Finishing tidak bisa dibatalkan. Owner dan admin membetulkan salah ketiknya di sini: jumlah per warna
 * dan size, line, atau tanggal setor. Server (koreksi-setoran.js) menulis baris koreksi dan, kalau line atau tanggalnya berubah, kiriman
 * pengganti. Baris lama tidak pernah diubah.
 * Pintu masuknya dua: tombol Koreksi di daftar Setoran yang tercatat (pdKartuTercatat_ memanggil kskTombol_) dan tautan
 * /p/produksi.html?koreksi=<ID setoran> dari tab Belum ditagih halaman Subkon (spTerapkanBagian_ memanggil kskTautan_ sesudah pendaratan).
 * Kartunya PD_KARTU.koreksi di #pd-ml. Hanya dimuat di /p/produksi.html, SESUDAH simpro-produksi.js dan SEBELUM simpro-spk.js.
 *
 * Keadaan kartu (m): id (ID yang diminta), dari (kartu sebelumnya), d (jawaban getKoreksiSetoran), idLine dan tgl (pilihan sekarang),
 * isi {"<kunci warna>|<size>": ketikan}, alasan, idp (ID Permintaan: tetap selama kartu terbuka, jadi Simpan ulang sesudah jawaban yang tidak
 * sampai tidak tercatat dua kali), hasil (jawaban simpan), muat (jatah line lain sedang dimuat).
 * Isian berkunci warna, bukan nomor baris: ganti line memuat daftar warna baru, angka yang sudah diketik tetap di warnanya.
 * Pemeriksaan di layar meniru server (batas = yang tercatat + yang masih dipegang line; paling sedikit = yang sudah diperiksa QC). Server tetap
 * memeriksa ulang di dalam kuncinya, jadi angka di layar yang basi tidak bisa meloloskan apa pun.
 * Semua kelas berawalan ksk-; gayanya di simpro-koreksi-setoran.css. PENJAGA: uji/jalan260.py; servernya segmen GH di uji-gs.js. */

function kskBoleh_() { const p = window.SP_PERAN; return p === "full" || p === "admin"; }
/** Tombol di daftar Setoran yang tercatat: jadi baju yang sudah diterima Finishing, bukan baris koreksi atau pengembalian. */
function kskTombol_(k) {
  const id = pdT_(k.idSetoran);
  if (!kskBoleh_() || !/^SET\d+-\d+$/.test(id) || (k.status !== "Diterima" && k.status !== "Ada Selisih") || k.jenisSetoran === "Dikembalikan") return "";
  return pdTombol_('Koreksi<span class="pd-sr"> setoran ' + pdE_(id) + '</span>', "kskBuka", id, "pd-kc");
}
function kskBuka_(id, dari) {
  const m = { j: "koreksi", id: pdT_(id), dari: dari || null, d: null, galat: "", idLine: "", tgl: "", isi: {}, alasan: "", idp: "KSK-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8) };
  pdMlBuka_(m); kskMuat_(m, "");
}
/** line kosong = line kiriman itu. Angka yang sudah diketik tidak ditimpa; yang belum pernah ada diisi jumlah tercatatnya. */
function kskMuat_(m, line) {
  const urut = spMuatMulai_("ksk"); m.galat = "";
  pdBaca_("getKoreksiSetoran", { payload: { idSetoran: m.id, idLine: line } }).then(function (d) {
    if (spMuatBasi_("ksk", urut) || PD_ML !== m) return false;
    const awal = !m.d; m.d = d; m.muat = false; m.idLine = pdT_(d.idLine); if (awal) m.tgl = pdT_(d.kiriman.tanggal);
    (d.warna || []).forEach(function (w) { w.size.forEach(function (s) { const k = w.kunci + "|" + s; if (!(k in m.isi)) m.isi[k] = Number(w.tercatat[s]) ? String(w.tercatat[s]) : ""; }); });
    return true;
  }).catch(function (e) {
    if (spMuatBasi_("ksk", urut) || PD_ML !== m) return false;
    m.muat = false; m.galat = spPesanGalat_(e, "Koreksi setoran"); if (m.d && line) m.idLine = pdT_(m.d.idLine); return true;
  }).then(function (kini) { if (kini) pdMlGambar_(); });
}
function kskQty_(m, w, s) { return parseInt(m.isi[w.kunci + "|" + s], 10) || 0; }
/** Ringkasan isian sekarang: total, ada yang berubah, jalur yang akan ditempuh server, dan kotak yang keluar batas. */
function kskHitungan_(m) {
  const d = m.d, K = d.kiriman, salah = []; let total = 0, ubah = false;
  d.warna.forEach(function (w) {
    let n = 0;
    w.size.forEach(function (s) {
      const v = kskQty_(m, w, s), t = Number(w.tercatat[s]) || 0, b = Number(w.batas[s]) || 0, mn = Number(w.min[s]) || 0; n += v;
      if (v !== t) ubah = true;
      if (v > b) salah.push({ w: w, s: s, teks: (d.warna.length > 1 ? w.warna + " " : "") + s + " paling banyak " + pdN_(b) });
      else if (v < t && v < mn) salah.push({ w: w, s: s, teks: (d.warna.length > 1 ? w.warna + " " : "") + s + " paling sedikit " + pdN_(mn) + " (sudah diperiksa QC)" });
    });
    if (n < w.total && n < w.minTotal) salah.push({ w: w, s: "", teks: (w.warna || "-") + " paling sedikit " + pdN_(w.minTotal) + " pcs (sudah diperiksa QC)" });
    total += n;
  });
  const pindah = total > 0 && (m.idLine !== K.idLine || m.tgl !== K.tanggal);
  return { total: total, ubah: ubah || pindah, pindah: pindah, nol: total === 0, salah: salah, sebelum: K.total };
}
function kskNamaLine_(d, id) { const l = (d.daftarLine || []).filter(function (x) { return x.idLine === id; })[0]; return l ? l.namaLine : id; }

function kskKartu_(m) {
  const d = m.d, K = d && d.kiriman, siapa = K ? pdE_(K.id) + ' &#183; ' + pdE_(K.idPurchaseOrder) : pdE_(m.id);
  const g = { judul: "Koreksi setoran", siapa: siapa, bd: "pd-form", lebar: true, kls: "ksk-ml" }, kembali = m.dari ? pdTombol_("Kembali", "balik", "") : pdTombol_("Tutup", "tutup", "");
  if (m.hasil) return kskHasil_(m, g);
  if (!d) return Object.assign(g, { isi: m.galat ? pdUlangHtml_(m.galat, "kskUlang", "") : spMuatHtml_("Memuat setoran..."), kaki: m.galat ? kembali : "" });
  const info = '<div class="pd-sel3"><div>Tercatat sekarang<b class="pd-num">' + pdN_(K.total) + ' pcs</b></div><div>Disetor<b class="ksk-kc">' + pdE_(pdTgl_(K.tanggal)) + '</b></div><div>Sudah diperiksa QC<b class="pd-num">' + pdN_(d.diperiksaQC) + ' pcs</b></div></div>' +
    '<p class="pd-cttn">' + (/^line\b/i.test(K.namaLine || "") ? "" : "Line ") + pdE_(K.namaLine || "-") + (K.subkon ? " (subkon)" : "") + ", disetor " + pdE_(K.disetorkanOleh || "-") + ", diterima " + pdE_(K.diterimaOleh || "-") + '.</p>';
  if (d.kunci) return Object.assign(g, { isi: info + '<div class="pd-galat ksk-kunci"><span>' + pdE_(d.kunci) + '</span></div>', kaki: kembali });
  const qc = Number(d.diperiksaQC) > 0, lines = (d.daftarLine || []).filter(function (l) { return l.aktif || l.idLine === K.idLine || l.idLine === m.idLine; });
  const pilihLine = '<label class="pd-fl"><span>Line penyetor</span><select id="ksk-line" data-ksk-line' + (qc || m.sibuk ? " disabled" : "") + '>' + lines.map(function (l) {
    return '<option value="' + pdE_(l.idLine) + '"' + (l.idLine === m.idLine ? " selected" : "") + '>' + pdE_(l.namaLine) + (l.subkon ? " (subkon)" : "") + (l.aktif ? "" : " (nonaktif)") + '</option>';
  }).join("") + '</select></label>';
  let isi = info + '<div class="pd-dua">' + pilihLine + pdIsian_("ksk-tgl", "Tanggal setor", m.tgl, "tgl", 'type="date" max="' + pdE_(d.hariIni) + '"' + (qc ? " disabled" : "")) + '</div>' +
    (qc ? '<p class="pd-cttn">Sudah ada yang diperiksa QC Finishing, jadi line dan tanggalnya tetap. Jumlahnya masih bisa dibetulkan, asal tidak kurang dari yang sudah diperiksa.</p>' : "");
  if (m.muat) isi += spMuatHtml_("Memuat jatah " + kskNamaLine_(d, m.idLine) + "...");
  else {
    if (m.galat) isi += '<div class="pd-galat"><span>' + pdE_(m.galat) + '</span></div>';
    if (d.jatahGalat && m.idLine !== K.idLine) isi += '<p class="pd-cttn pd-kotak"><span>' + pdE_(d.jatahGalat) + '</span></p>';
    isi += kskKisi_(m) + '<p class="pd-cttn pd-kotak" id="ksk-jalur"></p>' +
      pdIsian_("ksk-alasan", "Alasan koreksi", m.alasan, "alasan", 'type="text" maxlength="300" placeholder="mis. salah ketik, size M harusnya 23"') +
      '<p class="pd-cttn">Baris lamanya tidak diubah: selisihnya ditulis sebagai baris koreksi beserta alasan dan nama Anda. Upah borongan tidak ikut berubah, karena dihitung dari laporan harian.</p>';
  }
  // kaki HP 320 px hanya muat total dan satu tombol (jalan260 L1): jalan kembali ke daftar ada di isi, seperti tautan di kartu setoran
  if (m.dari) isi += '<button class="pd-taut" data-pd="balik" type="button">Kembali ke daftar setoran' + pdIkon_("kanan", 16) + '</button>';
  return Object.assign(g, { isi: isi, kakiKls: "pd-tot", kaki: m.muat ? "" : '<div>Tercatat ' + pdN_(K.total) + ' pcs<br>jadi <b class="pd-num" id="ksk-jadi">' + pdN_(K.total) + '</b> pcs</div>' + pdTombolUtama_(m, m.nol ? "Ya, nolkan" : "Simpan koreksi", "kskSimpan") });
}
function kskKisi_(m) {
  const d = m.d, beda = pdUnik_(d.warna.map(function (w) { return pdT_(w.artikel) + "|" + pdT_(w.style); })).length > 1;
  if (!d.warna.length) return pdKosong_("Tidak ada warna yang bisa dicatat", kskNamaLine_(d, m.idLine) + " tidak memegang potongan order ini.");
  return '<div class="pd-wr2">' + d.warna.map(function (w, i) {
    const nama = '<b>' + pdE_(w.warna || w.style || w.artikel) + '</b>' + (beda ? '<span>' + pdE_([w.artikel, w.style].filter(Boolean).join(", ")) + '</span>' : "");
    return '<div class="pd-wr"><div class="pd-wrk"><div>' + nama + '<span class="pd-num" data-ksk-sub="' + i + '"></span></div></div>' + w.size.map(function (s, y) {
      return '<label class="pd-ssz">' + pdE_(s) + '<span data-ksk-ket="' + i + '|' + y + '"></span><input id="ksk-q-' + i + '-' + y + '" inputmode="numeric" autocomplete="off" type="text" enterkeyhint="next" data-pd-qty="' + pdE_(w.kunci + "|" + s) + '" value="' + pdE_(m.isi[w.kunci + "|" + s]) + '"' + (m.sibuk ? " disabled" : "") + '></label>';
    }).join("") + '</div>';
  }).join("") + '</div>';
}
/** Dipanggil tiap angka diketik (pdMlGambar_ dan pendengar input simpro-produksi.js): hanya menulis ulang yang tidak berisi kotak isian. */
function kskHitung_(m) {
  const el = document.getElementById("pd-ml"); if (!m || !m.d || m.d.kunci || m.hasil || m.muat || !el) return;
  const d = m.d, h = kskHitungan_(m), t = document.getElementById("ksk-jadi"); if (t) t.textContent = pdN_(h.total);
  d.warna.forEach(function (w, i) {
    const n = w.size.reduce(function (a, s) { return a + kskQty_(m, w, s); }, 0), sub = el.querySelector('[data-ksk-sub="' + i + '"]');
    if (sub) sub.textContent = n === w.total ? (w.total ? "tercatat " + pdN_(w.total) + " pcs" : "belum ada di setoran ini") : "tercatat " + pdN_(w.total) + ", jadi " + pdN_(n) + " pcs";
    w.size.forEach(function (s, y) {
      const ket = el.querySelector('[data-ksk-ket="' + i + '|' + y + '"]'); if (!ket) return;
      const v = kskQty_(m, w, s), t0 = Number(w.tercatat[s]) || 0, b = Number(w.batas[s]) || 0, mn = Number(w.min[s]) || 0, lebih = v > b, kurang = !lebih && v < t0 && v < mn;
      ket.closest(".pd-ssz").classList.toggle("pd-le", lebih || kurang);
      ket.innerHTML = lebih ? '<span class="pd-mrh">paling banyak ' + pdN_(b) + '</span>' : kurang ? '<span class="pd-mrh">paling sedikit ' + pdN_(mn) + ' (QC)</span>'
        : (t0 ? 'tercatat <b class="pd-num">' + pdN_(t0) + '</b>' : 'belum ada') + '<small>paling banyak ' + pdN_(b) + (mn ? ", QC " + pdN_(mn) : "") + '</small>';
    });
  });
  const j = document.getElementById("ksk-jalur"); if (!j) return;
  const ke = pdE_(kskNamaLine_(d, m.idLine)) + ", " + pdE_(pdTgl_(m.tgl));
  j.innerHTML = '<span>' + (!h.ubah ? "Belum ada yang diubah. Betulkan angkanya, line, atau tanggalnya."
    : h.nol ? "Semua jadi 0: setoran ini dinolkan. Kalau salah order, catat ulang setorannya di order yang benar."
    : h.pindah ? "Setoran ini dinolkan, lalu dicatat ulang <b>" + pdN_(h.total) + " pcs</b> di " + ke + ". Statusnya langsung diterima, Finishing tidak perlu menerima lagi."
    : h.total === h.sebelum ? "Hanya selisih per size yang dicatat. Totalnya tetap <b>" + pdN_(h.total) + " pcs</b>."
    : "Hanya selisihnya yang dicatat, <b>" + (h.total > h.sebelum ? "tambah " : "kurang ") + pdN_(Math.abs(h.total - h.sebelum)) + " pcs</b>.") + '</span>';
}
function kskSimpan_() {
  const m = PD_ML; if (!m || m.j !== "koreksi" || m.sibuk || !m.d || m.d.kunci || m.muat || m.hasil) return;
  const d = m.d, h = kskHitungan_(m);
  if (!h.ubah) return pdMlPesan_("Belum ada yang diubah.", true);
  if (h.salah.length) return pdMlPesan_("Belum bisa disimpan: " + h.salah.map(function (x) { return x.teks; }).join("; ") + ".", true);
  if (!m.tgl || m.tgl > d.hariIni) return pdMlPesan_("Tanggal setor paling lambat hari ini.", true);
  if (pdT_(m.alasan).length < (Number(d.alasanMin) || 5)) return pdMlPesan_("Tulis alasan koreksinya. Alasan ini ikut tercatat, supaya jelas kenapa angkanya berubah.", true);
  if (h.nol && !m.nol) { m.nol = true; pdMlGambar_(); return pdMlPesan_("Semua jumlah 0, artinya setoran ini dinolkan. Tekan sekali lagi kalau memang begitu.", true); }
  if (!pdSesi_()) return;
  const baris = d.warna.map(function (w) { const q = {}; w.size.forEach(function (s) { const v = kskQty_(m, w, s); if (v) q[s] = v; }); return { brand: w.brand, artikel: w.artikel, style: w.style, warna: w.warna, sizeQty: q }; });
  m.sibuk = "Menyimpan..."; pdMlPesan_(""); pdMlGambar_();
  pdKirim_("simpanKoreksiSetoran", { idPermintaan: m.idp, idSetoran: d.kiriman.id, idLine: m.idLine, tanggal: m.tgl, alasan: pdT_(m.alasan), baris: baris }).then(function (r) {
    if (!r.h) return pdMlGagal_(m, "Koreksi belum tersimpan", r.putus ? "Jawaban server tidak sampai, jadi belum pasti tersimpan. Tekan Simpan sekali lagi: tidak akan tercatat dua kali." : r.teks);
    m.sibuk = ""; m.kotor = false; m.hasil = r.h;
    spSesudahTulis_("setoran"); pdSesudah_(PD_TURUNAN.setor);
    if (PD_ML === m) pdMlGambar_(true);
    pdKabar_(r.h.sudahTercatat ? "Koreksi ini sudah tersimpan sebelumnya, tidak dicatat dua kali." : "Koreksi " + r.h.idKiriman + " tersimpan.");
  });
}
function kskHasil_(m, g) {
  const h = m.hasil, ket = h.sudahTercatat ? "Koreksi ini sudah tersimpan sebelumnya. Tidak ada yang dicatat dua kali."
    : h.jalur === "pindah" ? "Setoran " + pdE_(h.idKiriman) + " dinolkan, lalu dicatat ulang sebagai <b>" + pdE_(h.idKirimanBaru) + "</b> di " + pdE_(h.namaLine) + ", " + pdE_(pdTgl_(h.tanggal)) + "."
    : h.jalur === "nol" ? "Setoran " + pdE_(h.idKiriman) + " dinolkan. Kalau salah order, catat ulang setorannya di order yang benar."
    : "Selisihnya dicatat sebagai baris koreksi. Baris lamanya tidak diubah.";
  return Object.assign(g, { judul: "Koreksi tersimpan", isi: (h.sudahTercatat ? "" : '<div class="pd-sel3"><div>Sebelum<b class="pd-num">' + pdN_(h.sebelum) + ' pcs</b></div><div>Sesudah<b class="pd-num">' + pdN_(h.sesudah) + ' pcs</b></div><div>Baris koreksi<b class="pd-num">' + pdN_(h.ditulis) + '</b></div></div>') +
    '<p class="pd-lun">' + ket + '</p><p class="pd-cttn">Nomor koreksi ' + pdE_(h.idKoreksi) + '. Laporan dan halaman Subkon ikut memakai angka barunya.</p>', kaki: m.dari ? pdTombol_("Kembali ke daftar", "kskBalik", "", "pd-ut") : pdTombol_("Selesai", "tutup", "", "pd-ut") });
}
/** Tautan dari halaman Subkon. Nilai URL hanya dipakai kalau berbentuk ID setoran, dan hanya keluar lewat pdE_. Sekali per muat halaman. */
function kskTautan_() {
  if (!KSK_ADA || window.KSK_TAUTAN_DIPAKAI) return;
  let id = ""; try { id = String(new URLSearchParams(window.location.search || "").get("koreksi") || "").trim(); } catch (e) { return; }
  if (!id) return; window.KSK_TAUTAN_DIPAKAI = true;
  if (!/^SET\d+(-\d+)?$/.test(id)) { pdKabarTetap_("Koreksi setoran", "Tautan koreksinya tidak berisi ID setoran yang sah.", []); return; }
  if (!kskBoleh_()) { pdKabarTetap_("Koreksi setoran", "Koreksi setoran hanya untuk owner dan admin.", []); return; }
  kskBuka_(id, null);
}

// Tanpa simpro-produksi.js (gagal dimuat) berkas ini diam: PD_KARTU, PD_AKSI, dan PD_ML tidak ada, dan mendaftar ke sana melempar galat di
// tingkat atas yang ikut tercatat sebagai galat halaman (jalan213, 239, 241, 251 merah, 22 Des 2026). Tombol Koreksi pun tidak ada, karena
// daftar setorannya milik simpro-produksi.js.
const KSK_ADA = typeof PD_KARTU !== "undefined" && typeof PD_AKSI !== "undefined";
if (KSK_ADA) {
PD_KARTU.koreksi = kskKartu_; PD_KARTU.koreksi.hitung = kskHitung_;
Object.assign(PD_AKSI, {
  kskBuka: function (id) { if (PD_ML && PD_ML.sibuk) return; if (!kskBoleh_()) { pdKabar_("Koreksi setoran hanya untuk owner dan admin."); return; } kskBuka_(id, PD_ML && PD_ML.j === "tercatat" ? PD_ML : null); },
  kskUlang: function () { const m = PD_ML; if (m && m.j === "koreksi") { kskMuat_(m, m.d ? m.idLine : ""); pdMlGambar_(); } },
  kskSimpan: kskSimpan_,
  kskBalik: function () { const m = PD_ML, d = m && m.dari; if (!d) { pdMlTutup_(); return; } pdMlBuka_(d); if (d.j === "tercatat") pdTercatatMuat_(d); }
});
document.addEventListener("change", function (ev) {
  const t = ev.target, m = PD_ML; if (!t || !t.hasAttribute || !t.hasAttribute("data-ksk-line") || !m || m.j !== "koreksi" || m.sibuk || !m.d) return;
  m.idLine = t.value; m.muat = true; m.nol = false; m.kotor = true; m.pesan = null; kskMuat_(m, t.value); pdMlGambar_();
});
document.addEventListener("input", function (ev) {   // tanggal: jalurnya (dicatat ulang atau selisih saja) berubah, kotak isian tetap
  const m = PD_ML; if (ev.target && ev.target.id === "ksk-tgl" && m && m.j === "koreksi") kskHitung_(m);
});
}
