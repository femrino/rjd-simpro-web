/* ============================================================
 * TIGA FORM HALAMAN PRODUKSI: ORDERAN MASUK, QC FINISHING, PACKING (16 Des 2026; Femri memilih opsi A untuk ketiganya)
 * ============================================================
 * Hanya dimuat di /p/produksi.html, SESUDAH simpro-produksi.js (kartu melayang, tombol, warna) dan SEBELUM simpro-spk.js: pernyataan tingkat
 * atas di sini tidak membaca milik simpro-spk.js. Semua sambungan dari berkas lain memakai typeof: kalau berkas ini gagal dimuat, yang terbuka
 * form lamanya (kartu proofing lama, subtab QC Finishing dan Packing lama). Form lama itu cadangan, bukan kode mati.
 *
 * Orderan Masuk = lembar periksa di #om-proofing-overlay. Isian pengajuannya tetap isian form order yang dibuat omBukaModalProofing
 *   (simpro-global.js). Lembarnya MEMBACA isian itu dan hanya menulis satu hal: harga. "Ubah" membuka isian yang sama dalam rupa Form Order.
 * QC Finishing dan Packing = kartu di #pd-ml (PD_KARTU.periksa, PD_KARTU.tahan, PD_KARTU.kemas).
 * Semua kelas berawalan fp-; gayanya di simpro-form-produksi.css. Wadahnya <div>, bukan <section>/<header>/<footer>: skin Blogger memberi ketiganya
 * jarak dan latar navy untuk bagian halaman. */

/* simpro-produksi.js tidak termuat (gagal diunduh, atau dicabut dari VERSI.json): berkas ini diam tanpa galat, dan form lama yang terbuka.
   Karena itu pernyataan tingkat atas menulis ke FP_AKSI dan FP_KARTU, bukan langsung ke PD_AKSI dan PD_KARTU. */
const FP_ADA = typeof PD_AKSI === "object", FP_AKSI = FP_ADA ? PD_AKSI : {}, FP_KARTU = FP_ADA ? PD_KARTU : {};
if (FP_ADA) PD_IKON.lain = ["M5 12v.01", "M12 12v.01", "M19 12v.01"];

/* ---------- potongan bersama ---------- */

function fpBtn_(teks, aksi, v, kls, mati) { return '<button class="pd-btn' + (kls ? " " + kls : "") + '" data-pd="' + aksi + '" data-v="' + pdE_(v) + '" type="button"' + (mati ? " disabled" : "") + '>' + teks + '</button>'; }
/** Tautan kecil bergaris bawah. sr = tambahan yang hanya dibaca pembaca layar ("Ubah" saja tidak menyebut apa). */
function fpTaut_(teks, aksi, v, sr) { return '<button class="fp-tt" data-pd="' + aksi + '" data-v="' + pdE_(v) + '" type="button">' + teks + (sr ? '<span class="pd-sr"> ' + pdE_(sr) + '</span>' : "") + '</button>'; }
function fpWrh_(judul, kanan) { return '<div class="fp-wrh"><b>' + judul + '</b>' + (kanan || "") + '</div>'; }
function fpBlok_(judul, kanan, isi, kls) { return '<div class="fp-wr' + (kls ? " " + kls : "") + '">' + fpWrh_(judul, kanan) + isi + '</div>'; }
function fpDd_(dt, dd) { return dd ? '<div><dt>' + dt + '</dt><dd>' + dd + '</dd></div>' : ""; }
function fpSelesai_(judul, teks, tombol) { return '<div class="fp-sls"><i>' + pdIkon_("centang", 24, 2.5) + '</i><b>' + judul + '</b>' + (teks ? '<p>' + teks + '</p>' : "") + (tombol ? '<div>' + tombol + '</div>' : "") + '</div>'; }
function fpJumlah_(a, f) { return a.reduce(function (t, x) { return t + (Number(f ? f(x) : x) || 0); }, 0); }

function fpRp_(n) { return "Rp " + (Number(n) || 0).toLocaleString("id-ID", { maximumFractionDigits: 2 }); }
/** Untuk kotak yang sempit: Rp 33,3 jt. Angka utuhnya selalu ada di kaki lembar yang sama. */
function fpRpSingkat_(n) {
  const s = function (x, desimal, satuan) { return "Rp " + x.toLocaleString("id-ID", { maximumFractionDigits: desimal }) + satuan; };
  return n < 1e6 ? fpRp_(n) : n < 1e9 ? s(n / 1e6, 1, " jt") : s(n / 1e9, 2, " M");
}
/** Kotak uang: titik = pemisah ribuan, koma = desimal. */
function fpRpAngka_(t) { const n = Number(pdT_(t).replace(/\./g, "").replace(",", ".")); return isFinite(n) ? n : 0; }
function fpRpRapi_(t) {
  const s = String(t).replace(/[^\d,]/g, ""), k = s.indexOf(","), utuh = (k < 0 ? s : s.slice(0, k)).replace(/^0+(?=\d)/, "");
  return utuh.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + (k < 0 ? "" : "," + s.slice(k + 1).replace(/,/g, "").slice(0, 2));
}
function fpRpTampil_(n) { return Number(n) ? Number(n).toLocaleString("id-ID", { maximumFractionDigits: 2 }) : ""; }
/** Titik ribuan disisipkan sambil mengetik; kursornya tetap di belakang angka yang sama. */
function fpRpKetik_(f) {
  const rapi = fpRpRapi_(f.value); if (rapi === f.value) return;
  const kiri = f.value.slice(0, f.selectionStart === null ? f.value.length : f.selectionStart).replace(/[^\d,]/g, "").length;
  f.value = rapi; let i = 0; for (let n = 0; i < rapi.length && n < kiri; i++) if (rapi[i] !== ".") n++;
  f.setSelectionRange(i, i);
}

/* ---------- foto dan lampiran: kartu di tengah layar, bukan tab baru ---------- */

let FP_FOTO = null;   // { daftar: [{ url, nama }], i }
function fpFotoBuka_(daftar, i) {
  let el = document.getElementById("fp-foto");
  if (!el) {
    el = document.createElement("dialog"); el.id = "fp-foto"; el.setAttribute("aria-labelledby", "fp-foto-judul");
    el.addEventListener("click", function (ev) { if (ev.target === el) el.close(); });
    el.addEventListener("close", function () { FP_FOTO = null; el.innerHTML = ""; });
    document.body.appendChild(el);
  }
  FP_FOTO = { daftar: daftar, i: i }; fpFotoGambar_(); if (!el.open) el.showModal();
}
function fpFotoGambar_() {
  const F = FP_FOTO, n = F.daftar.length, x = F.daftar[F.i], el = document.getElementById("fp-foto"), img = new Image();
  el.innerHTML = '<div class="fp-foto-dlm"><div class="fp-foto-kep"><h2 id="fp-foto-judul">' + pdE_(x.nama) + (n > 1 ? ' <i>' + (F.i + 1) + ' dari ' + n + '</i>' : "") + '</h2><button aria-label="Tutup" data-pd="fpFotoTutup" type="button">' + pdIkon_("tutup", 20) +
    '</button></div><div class="fp-foto-bd"><p>Memuat foto...</p></div><div class="fp-foto-kk">' + (n > 1 ? fpBtn_(pdIkon_("kiri", 18) + '<span class="pd-sr">Foto sebelumnya</span>', "fpFotoGeser", -1) + fpBtn_(pdIkon_("kanan", 18) + '<span class="pd-sr">Foto berikutnya</span>', "fpFotoGeser", 1) : "") +
    '<a class="pd-btn"' + rjdHrefAman_(x.url) + ' target="_blank" rel="noopener">Buka di Drive</a></div></div>';
  const bd = el.querySelector(".fp-foto-bd");
  img.alt = x.nama; img.onload = function () { bd.replaceChildren(img); };
  img.onerror = function () { bd.firstElementChild.textContent = "Tidak bisa ditampilkan di sini. Coba buka di Drive."; };
  img.src = "https://drive.google.com/thumbnail?id=" + encodeURIComponent(rjdDriveFileId_(x.url)) + "&sz=w1600";
}
/** Deretan gambar kecil. daftar = semua foto yang bisa digeser, mulai = nomor foto pertama deretan ini di daftar itu. */
function fpFotoKecil_(foto, mulai) {
  return foto.map(function (x, i) {
    const id = rjdDriveFileId_(x.url);   // bukan berkas Drive: tidak ada gambarnya, jadi tautan biasa
    return id ? '<button class="fp-ft" data-pd="fpFoto" data-v="' + (mulai + i) + '" type="button"><img alt="' + pdE_(x.nama) + '" loading="lazy" src="https://drive.google.com/thumbnail?id=' + pdE_(id) + '&amp;sz=w200" onerror="this.parentNode.classList.add(\'fp-ft-g\')"><span>' + pdE_(x.pendek) + '</span></button>'
      : '<a class="fp-ft fp-ft-g"' + rjdHrefAman_(x.url) + ' target="_blank" rel="noopener"><span>' + pdE_(x.pendek) + '</span></a>';
  }).join("");
}
FP_AKSI.fpFoto = function (i) { const f = fpOm_(); if (f && f.foto && f.foto[i]) fpFotoBuka_(f.foto, Number(i)); };
FP_AKSI.fpFotoGeser = function (v) { if (!FP_FOTO) return; const n = FP_FOTO.daftar.length; FP_FOTO.i = (FP_FOTO.i + Number(v) + n) % n; fpFotoGambar_(); };
FP_AKSI.fpFotoTutup = function () { document.getElementById("fp-foto").close(); };

/* ============================================================
 * 1. ORDERAN MASUK: LEMBAR PERIKSA
 * ============================================================
 * Keadaannya di overlay.__fp: g (baris pengajuan), mode ("lembar" | "ubah" | "jadi"), baru (klien belum dikenal), baca (bukan lagi menunggu),
 * sama (satu harga untuk semua warna satu produk), tanya ("" | "harga" | "tolak" | "hapus": pertanyaan di kaki lembar), sibuk + di (tulisan
 * selagi mengirim, dan tombol mana yang mengirim), pesan, hasil. Angkanya selalu dihitung dari isian form, jadi lembar dan form tidak bisa berbeda.
 *
 * Cacat lama yang dibereskan di sini: Setujui Order memakai harga yang TERSIMPAN di sheet, jadi harga yang baru diketik dan belum disimpan hilang
 * tanpa kabar. Sekarang yang belum tersimpan disimpan dulu, baru disetujui; penyimpanan yang gagal menghentikan persetujuannya. */

const FP_OM_BARU = "Menunggu Verifikasi Klien Baru";
let FP_OM_JADI = "";   // pengajuan yang terakhir jadi PO, juga kalau lembarnya sudah ditutup
let FP_OM_DIAM = false;   // lembar yang dibangun ulang sesudah menyimpan tidak muncul dengan gerak lagi

function fpOm_() { const ov = document.getElementById("om-proofing-overlay"); return ov && ov.__fp ? ov.__fp : null; }
function fpOmBerubah_(f) { const o = f.ov.__ofr; return o.awal !== undefined && ofrSidik_(f.ov) !== o.awal; }

/** Dipanggil omBukaModalProofing sesudah kartu lamanya berdiri dan terisi. */
function fpPasangMasuk_(ov, g, idx) {
  if (!FP_ADA) return;
  const baru = g.status === FP_OM_BARU;
  const f = ov.__fp = { ov: ov, g: g, idx: idx, mode: "lembar", baru: baru, baca: !baru && g.status !== "Pending", sama: true, lain: false, tanya: "", alasan: "", betulkan: false, sibuk: "", di: "", pesan: null, hasil: null, foto: [], cocok: { d: null, gagal: "", pilih: "", cari: null, wa: true, portal: false },
    klien: { nama: pdT_(g.namaPerusahaanBaru), kontak: pdT_(g.picBaru), tlp: pdT_(g.noWaBaru), email: pdT_(g.emailBaru) } };
  fpOmSusunForm_(ov, g);
  ov.classList.add("fp-ov"); ov.classList.toggle("fp-diam", FP_OM_DIAM); ov.dataset.fp = f.mode;
  ov.appendChild(fpOmKerangka_(f));
  f.sama = Array.from(ov.querySelectorAll(".of-item-card")).every(function (k) { return pdUnik_(Array.from(k.querySelectorAll(".of-f-harga")).map(function (h) { return String(Number(h.value) || 0); })).length < 2; });
  const lampiran = omBuildLampiranLinksHtml_(g.urlFileLainnya, "", "File lain");
  ofrPasang_(ov, { items: "om-proofing-items", tanggal: "om-proofing-target", jadwal: "om-proofing-jadwal", kaink: "om-proofing-kaink", catatan: "om-proofing-catatan-klien", berkas: "om-proofing-file", galat: "om-proofing-galat", tombol: "om-simpan-btn",
    simpan: true, langsung: true, staf: true, opsiItem: { harga: true }, berkasLama: lampiran, sesudah: fpOmGambar_ });
  let luar = false;
  ov.addEventListener("mousedown", function (ev) { luar = ev.target === ov; });
  ov.addEventListener("click", function (ev) { if (ev.target === ov && luar && f.mode !== "ubah" && !f.sibuk && !fpOmBerubah_(f)) omTutupModalProofing(); });
  if (window.visualViewport) {   // papan ketik HP memendekkan layar: kartunya ikut, jadi kakinya tetap terlihat
    const u = function () { if (!ov.isConnected) { window.visualViewport.removeEventListener("resize", u); return; } if (window.visualViewport.scale <= 1.01) ov.style.setProperty("--fp-tinggi", Math.round(window.visualViewport.height) + "px"); };
    window.visualViewport.addEventListener("resize", u);
  }
  ov.querySelector(".fp-md").focus({ preventScroll: true });
  if (baru) fpOmCocokMuat_(f);
}
/** Isi kartu lama ditata ulang menjadi bentuk yang dikenal ofrPasang_: isian, satu wadah pengiriman, satu bilah tombol. Simpul isiannya sama, tidak dibuat ulang. */
function fpOmSusunForm_(ov, g) {
  const m = ov.querySelector(".lp-edit-modal"), kaki = m.querySelector(".lp-edit-modal-foot"), isi = document.createElement("div");
  let berkas = document.getElementById("om-proofing-file");
  if (!berkas) { berkas = document.createElement("input"); berkas.type = "file"; berkas.id = "om-proofing-file"; berkas.multiple = true; }   // klien baru: kartu lama tidak membuatnya
  isi.className = "of-r-isi"; isi.append(document.getElementById("om-proofing-items"), document.getElementById("om-proofing-target").closest(".of-form-section"), berkas);
  m.querySelector(".lp-edit-modal-body").replaceChildren(isi);
  m.querySelector(".lp-edit-modal-title").textContent = "Ubah pengajuan";
  m.querySelector(".lp-edit-modal-sub").textContent = pdT_(g.namaKlien) || pdT_(g.namaPerusahaanBaru) || "(tanpa nama)";
  const x = m.querySelector(".lp-edit-close"); x.removeAttribute("onclick"); x.setAttribute("data-pd", "fpOmBatalUbah"); x.setAttribute("aria-label", "Kembali ke lembar periksa");
  kaki.className = "lp-edit-modal-foot of-r-bar";
  kaki.innerHTML = '<div class="hidden of-r-galat" id="om-proofing-galat" role="alert"></div><button class="lp-edit-cancel" data-pd="fpOmBatalUbah" type="button">Batal</button><button class="lp-edit-save" data-pd="fpOmSimpanUbah" id="om-simpan-btn" type="button">Simpan perubahan</button>';
}
function fpOmKerangka_(f) {
  const s = document.createElement("div"), w = function (k) { return '<div data-fp-b="' + k + '"></div>'; };
  s.className = "fp-md"; s.tabIndex = -1; s.setAttribute("role", "dialog"); s.setAttribute("aria-modal", "true"); s.setAttribute("aria-labelledby", "fp-om-judul");
  s.innerHTML = '<div class="fp-kep" data-fp-b="kepala"></div><div class="fp-bd">' + w("jadi") + w("klien") + w("tiga") + '<div class="fp-km"><div class="fp-wr">' + w("harga") + w("simpan") + '</div>' + w("warna") + w("rinci") + '</div></div><p class="fp-psn" role="alert" hidden></p><div class="fp-kk" data-fp-b="kaki"></div>';
  s.addEventListener("input", function (ev) {   // sebelum ofrPasang_ (di overlay) menghitung ulang tampilannya
    const t = ev.target, h = t.getAttribute("data-fp-harga"), i = t.getAttribute("data-fp-isi"), a = t.getAttribute("data-fp-cocok"), c = f.cocok;
    // Pilihan dan centang dicatat di sini, bukan di "change": sesudah "input" lembarnya digambar ulang dan centangnya kembali ke keadaan yang tercatat.
    if (a === "pilih") { c.pilih = t.value; c.wa = true; c.portal = false; }   // izin masuk Portal Klien tidak terbawa ke klien lain yang dipilih sesudahnya
    else if (a) c[a] = t.checked;
    else if (h) { fpRpKetik_(t); fpOmTulisHarga_(f, h, t.value); } else if (i === "alasan") f.alasan = t.value; else if (i === "cari") { f.cocok.cari = t.value; fpOmCocokLepas_(f); } else if (i) f.klien[i] = t.value;
    f.pesan = null;
  });
  s.addEventListener("click", function (ev) { if (f.lain && !ev.target.closest(".fp-kn")) { f.lain = false; fpOmGambar_(); } });
  return s;
}

/** Isi pengajuan seperti yang akan dikirim, ditambah harganya. */
function fpOmData_(f) {
  const a = ofrKartu_(f.ov).map(ofrBaca_).filter(function (p) { return p.terisi; });
  a.forEach(function (p) {
    p.warna = p.warna.filter(function (w) { return w.nama || w.jumlah; });
    p.warna.forEach(function (w) { w.kotak = w.blok.querySelector(".of-f-harga"); w.harga = w.kotak ? Number(w.kotak.value) || 0 : 0; });
  });
  const semua = [].concat.apply([], a.map(function (p) { return p.warna; }));
  return { produk: a, warna: semua, pcs: fpJumlah_(semua, function (w) { return w.jumlah; }), nilai: fpJumlah_(semua, function (w) { return w.jumlah * w.harga; }), kosong: semua.filter(function (w) { return !w.harga; }) };
}
/** v = "nomor produk|nomor warna", atau "nomor produk|s" = satu harga untuk semua warnanya. */
function fpOmTulisHarga_(f, v, teks) {
  const a = v.split("|"), p = f.D.produk[a[0]], n = pdT_(teks) === "" ? "" : String(fpRpAngka_(teks));
  (a[1] === "s" ? p.warna : [p.warna[a[1]]]).forEach(function (w) { w.kotak.value = n; });
}

/* ---------- menggambar lembar ---------- */

function fpOmGambar_() {
  const f = fpOm_(); if (!f || !f.ov.__ofr) return;
  const fokus = document.activeElement, D = f.D = fpOmData_(f), b = function (k) { return f.ov.querySelector('.fp-md [data-fp-b="' + k + '"]'); }, jadi = f.mode === "jadi";
  fpOmHargaForm_(f); f.ov.dataset.fp = f.mode;
  if (f.mode === "ubah") return;
  const n = D.produk.length ? pdNama_(D.produk[0].artikel, D.produk[0].style) : { nama: "(item belum bernama)", gaya: "" };
  dbepIsi_(b("kepala"), '<div><h2 id="fp-om-judul">' + pdE_(n.nama || "(item belum bernama)") + (D.produk.length > 1 ? " +" + (D.produk.length - 1) : "") + (n.gaya ? ' <i>' + pdE_(n.gaya) + '</i>' : "") + '</h2><p>' + pdE_(fpOmSiapa_(f)) + '</p></div><div class="fp-kn">' +
    (jadi ? "" : '<button aria-expanded="' + f.lain + '" aria-label="Tindakan lain" data-pd="fpOmLain" type="button">' + pdIkon_("lain", 20, 3) + '</button>' + (f.lain ? fpOmMenu_(f) : "")) + '<button aria-label="Tutup" data-pd="fpOmTutup" type="button">' + pdIkon_("tutup", 20) + '</button></div>');
  ["klien", "tiga"].forEach(function (k) { b(k).hidden = jadi; }); b("jadi").hidden = !jadi; f.ov.querySelector(".fp-km").hidden = jadi;
  if (jadi) dbepIsi_(b("jadi"), fpOmHasil_(f));
  else {
    dbepIsi_(b("klien"), f.baru ? fpOmKlien_(f) : "");
    if (f.baru) fpOmCocokIsi_(f);
    dbepIsi_(b("tiga"), fpOmTiga_(D));
    dbepIsi_(b("harga"), fpOmHarga_(f, D));   // isinya tidak boleh bergantung pada yang sedang diketik: kotaknya akan terganti di tengah ketikan
    dbepIsi_(b("simpan"), f.baca || !fpOmBerubah_(f) ? "" : '<p class="fp-kos">' + (f.baru ? "Harga ini belum tersimpan, dan ikut tersimpan saat order disetujui." : "Harga ini belum tersimpan. " + fpTaut_(f.sibuk && f.di === "harga" ? f.sibuk : "Simpan harga", "fpOmSimpanHarga")) + '</p>');
    dbepIsi_(b("warna"), fpBlok_("Warna dan ukuran", f.baru || f.baca ? "" : fpTaut_("Ubah", "fpOmUbah", "warna", "warna dan ukuran"), fpOmWarna_(D)));
    dbepIsi_(b("rinci"), fpOmRinci_(f, D));
    b("harga").querySelectorAll("[data-fp-harga]").forEach(function (t) {   // nilainya dipasang sesudah HTML-nya: kotak yang sedang diketik tidak disentuh
      if (t === document.activeElement) return;
      const a = t.getAttribute("data-fp-harga").split("|"), w = D.produk[a[0]].warna[a[1] === "s" ? 0 : a[1]], v = fpRpTampil_(w.harga); if (t.value !== v) t.value = v;
    });
  }
  f.ov.querySelector(".fp-bd").inert = !!f.sibuk;
  const p = f.ov.querySelector(".fp-psn"); p.hidden = !f.pesan; p.textContent = f.pesan ? f.pesan.t : ""; p.classList.toggle("fp-galat", !!(f.pesan && f.pesan.galat));
  dbepIsi_(b("kaki"), fpOmKaki_(f, D));
  f.ov.querySelectorAll(".fp-md [data-fp-isi]").forEach(function (t) { const n = t.getAttribute("data-fp-isi"), v = n === "alasan" ? f.alasan : n === "cari" ? f.cocok.cari : f.klien[n]; if (t.value !== v) t.value = v; });   // kotaknya bisa baru dibuat ulang
  if (fokus && !fokus.isConnected) f.ov.querySelector(".fp-md").focus({ preventScroll: true });   // tombol yang barusan ditekan ikut terganti: papan ketik tetap di lembar ini
}
function fpOmSiapa_(f) { return pdT_(f.g.namaKlien) || f.klien.nama || "(tanpa nama)"; }
function fpOmMenu_(f) {
  const h = [pdCetakHtml_(f.g.idOrderRequest)];
  if (!f.baca && !f.baru) h.push(fpBtn_("Tolak pengajuan", "fpOmTanya", "tolak"));
  if (f.g.status !== "Disetujui") h.push(fpBtn_("Hapus", "fpOmTanya", "hapus"));
  return '<div class="fp-mnu">' + h.join("") + '</div>';
}
function fpOmTiga_(D) {
  const iso = document.getElementById("om-proofing-target").value;
  return '<div class="fp-sel3"><div>Jumlah<b class="pd-num">' + pdN_(D.pcs) + '</b></div><div>Target kirim<b>' + (iso ? pdTgl_(iso).replace(/ \d{4}$/, "") : '<em>belum diisi</em>') + '</b></div><div>Nilai order<b class="pd-num">' + (D.nilai ? fpRpSingkat_(D.nilai) : '<em>menunggu harga</em>') + '</b></div></div>';
}
/* Pengajuan "klien baru" bisa saja klien lama yang emailnya belum terdaftar, jadi staf menjawab "Klien ini siapa?" sebelum menerimanya (17 Des 2026,
   keputusan Femri: opsi B). Yang mirip dicari di server (getKlienCocok), tidak ada yang terpilih di awal. Daftar, simpanan, dan tombolnya di wadah
   sendiri-sendiri: kotak cari yang sedang diketik tidak ikut terganti. Pilihannya radio dan centang sungguhan, keadaannya dipasang sesudah HTML-nya. */
function fpOmKlien_(f) {
  const k = f.klien, c = f.cocok, google = fpOmGoogle_(f), w = function (n) { return '<div data-fp-b="' + n + '"></div>'; };
  const isian = function (n, label, jenis) { return '<label class="pd-fl"><span>' + label + '</span><input autocomplete="off" data-fp-isi="' + n + '" id="fp-om-k-' + n + '" maxlength="120" type="' + jenis + '"></label>'; };
  return fpBlok_("Klien ini siapa?", '<span class="pd-kun">' + (google ? "mengaku pernah order" : "cocokkan dulu") + '</span>', (f.betulkan ? '<div class="fp-dlm">' + isian("nama", "Nama klien", "text") + isian("kontak", "Nama kontak", "text") + isian("tlp", "WhatsApp", "tel") + (google ? "" : isian("email", "Email", "email")) + '</div>'
    : '<dl class="fp-dd">' + fpDd_("Nama", pdE_(k.nama) || '<span class="pd-kun">belum diisi</span>') + fpDd_("Kontak", pdE_(k.kontak)) + fpDd_("WhatsApp", pdE_(k.tlp)) + fpDd_("Email", k.email ? fpSurel_(k.email) + (google ? ' <small>masuk dengan Google</small>' : "") : "") + '</dl><div class="fp-dlm3">' + fpTaut_("Betulkan", "fpOmBetulkan", "", "data klien") + '</div>') +
    (c.cari === null ? "" : '<p class="fp-sub">Cari klien</p><div class="fp-dlm fp-cck"><label class="pd-fl"><input aria-label="Cari klien" autocomplete="off" data-fp-isi="cari" id="fp-om-cari" maxlength="80" placeholder="Nama klien" type="search"></label></div>') +
    '<div aria-label="Klien ini siapa" role="radiogroup">' + w("cocok") + '</div>' + w("cocokSimpan") + w("cocokTombol"), "fp-pen");
}
/** Email panjang di layar sempit terputus di titik atau @, bukan di tengah kata. */
function fpSurel_(t) { return pdE_(t).replace(/[@.]/g, "<wbr>$&"); }
/** Email yang dibuktikan pengirimnya lewat masuk Google. Tandanya ditulis server, tidak bisa diketik dari form. */
function fpOmGoogle_(f) { const m = /^\(Google: ([^()\s]+)\)$/.exec(pdT_(f.g.diajukanOleh)); return m ? m[1] : ""; }
function fpOmCocokAmbil_(f) { return ((f.cocok.d || {}).semua || []).filter(function (x) { return x.id === f.cocok.pilih; })[0] || null; }
/** Yang sedang tampil: yang mirip, atau hasil pencarian (tanpa ketikan: yang terakhir order). */
function fpOmCocokDaftar_(f) {
  const c = f.cocok, d = c.d; if (!d) return { a: [], lagi: 0 };
  if (c.cari === null) return { a: d.mirip, lagi: 0 };
  const kata = c.cari.toLowerCase().split(/\s+/).filter(Boolean), cocok = kata.length ? d.semua.filter(function (x) { const t = (x.nama + " " + x.id).toLowerCase(); return kata.every(function (k) { return t.indexOf(k) !== -1; }); })
    : d.semua.slice().sort(function (x, y) { return x.terakhir === y.terakhir ? 0 : x.terakhir < y.terakhir ? 1 : -1; });
  const n = kata.length ? 8 : 5; return { a: cocok.slice(0, n), lagi: Math.max(0, cocok.length - n) };
}
/** Pilihan yang tersembunyi oleh ketikan dilepas: yang tidak terlihat tidak boleh ikut tercatat. */
function fpOmCocokLepas_(f) { const c = f.cocok; if (c.pilih && !fpOmCocokDaftar_(f).a.some(function (x) { return x.id === c.pilih; })) { c.pilih = ""; c.portal = false; } }
function fpOmCocokIsi_(f) {
  const c = f.cocok, d = c.d, k = f.klien, b = function (n) { return f.ov.querySelector('.fp-md [data-fp-b="' + n + '"]'); }, cari = c.cari !== null, sibuk = f.sibuk && f.di === "klien";
  const baris = function (jenis, nama, v, judul, ket) { return '<label class="fp-cc"><input data-fp-cocok="' + nama + '"' + (jenis === "radio" ? ' name="fp-om-cocok"' : "") + ' type="' + jenis + '" value="' + pdE_(v) + '"><i></i><span><b>' + judul + '</b>' + (ket ? '<small>' + ket + '</small>' : "") + '</span></label>'; };
  const order = function (x) { return x.order ? pdN_(x.order) + " order" + (x.terakhir ? ", terakhir " + pdTgl_(x.terakhir) : "") : "belum ada order"; };
  const daftar = fpOmCocokDaftar_(f), klienBaru = baris("radio", "pilih", "baru", "Memang klien baru", "belum pernah order"), pindah = '<div class="fp-dlm3 fp-ccp">' + (cari ? fpTaut_("Kembali", "fpOmCari", "") : fpTaut_("Cari klien lain", "fpOmCari", "1")) + '</div>';
  const klien = daftar.a.map(function (x) { return baris("radio", "pilih", x.id, pdE_(x.nama), pdE_(cari ? order(x) : x.alasan.join(", "))); }).join("");
  let h;
  if (c.gagal) h = '<p class="fp-kos">Daftar klien gagal dimuat. ' + pdE_(c.gagal) + ' ' + fpTaut_("Coba lagi", "fpOmCocok") + '</p>' + klienBaru;
  else if (!d) h = '<p class="fp-kos" role="status">Mencari klien yang mirip...</p>';
  else if (cari) h = (klien || '<p class="fp-kos">Tidak ada klien bernama "' + pdE_(pdT_(c.cari)) + '".</p>') + (daftar.lagi && pdT_(c.cari) ? '<p class="fp-kos">' + pdN_(daftar.lagi) + ' lagi, ketik lebih lengkap.</p>' : "") + pindah;
  else h = (klien ? '<p class="fp-sub">Mirip dengan klien yang sudah ada</p>' + klien : '<p class="fp-kos">Tidak ada klien yang mirip.' + (fpOmGoogle_(f) ? " Pengirimnya mengaku pernah order, jadi cari dulu namanya." : "") + '</p>') + klienBaru + pindah;
  dbepIsi_(b("cocok"), h);
  const x = fpOmCocokAmbil_(f), google = d ? d.emailGoogle : "", milikLain = google && d.emailMilik && x && d.emailMilik !== x.id;
  const simpan = !x ? "" : (x.waKosong && k.tlp ? baris("checkbox", "wa", "1", "WhatsApp " + pdE_(k.tlp), "di data kliennya masih kosong") : "") +
    (google && !d.emailMilik && !x.emailPenuh ? baris("checkbox", "portal", "1", "Boleh masuk Portal Klien", fpSurel_(google) + " jadi bisa melihat semua order dan invoice klien ini") : "");
  const ket = !x ? "" : milikLain ? "Email pengirimnya sudah dipakai klien lain, jadi tidak bisa diberi izin masuk Portal Klien di sini." : google && !d.emailMilik && x.emailPenuh ? "Ketiga tempat email klien ini sudah terisi. Aturnya di Profil Klien."
    : k.email && !google ? "Emailnya tidak ikut disimpan, karena email dipakai untuk masuk Portal Klien. Kalau sudah pasti benar, tambahkan di Profil Klien." : "";
  dbepIsi_(b("cocokSimpan"), (simpan ? '<p class="fp-sub">Sekalian disimpan ke ' + pdE_(x.nama) + '</p>' + simpan : "") + (ket ? '<p class="fp-kos">' + ket + '</p>' : ""));
  dbepIsi_(b("cocokTombol"), '<div class="fp-dlm2 fp-cct">' + fpBtn_("Tolak pengajuan", "fpOmTanya", "tolak", "", f.sibuk) + fpBtn_(sibuk ? f.sibuk : c.pilih === "baru" ? "Terima klien baru" : "Catat ke klien ini", "fpOmTerima", "", "pd-ut", f.sibuk || !c.pilih) + '</div>');
  f.ov.querySelectorAll(".fp-md [data-fp-cocok]").forEach(function (t) { const a = t.getAttribute("data-fp-cocok"), v = a === "pilih" ? t.value === c.pilih : c[a]; if (t.checked !== v) t.checked = v; });
}
/** Klien yang mirip diminta begitu lembarnya terbuka. Jawaban untuk lembar yang sudah ditutup dibuang. */
function fpOmCocokMuat_(f) {
  f.cocok.gagal = "";
  return fpOmKirim_({ action: "getKlienCocok", idOrderRequest: f.g.idOrderRequest }).then(function (r) {
    if (fpOm_() !== f || !f.baru) return;
    if (r.h && Array.isArray(r.h.semua)) f.cocok.d = { mirip: r.h.mirip || [], semua: r.h.semua, emailGoogle: pdT_(r.h.emailGoogle), emailMilik: pdT_(r.h.emailMilik) }; else f.cocok.gagal = r.teks || "Jawabannya tidak lengkap.";
    fpOmGambar_();
  });
}
function fpOmHarga_(f, D) {
  const banyak = D.produk.length > 1, warnaBanyak = D.produk.some(function (p) { return p.warna.length > 1; });
  const teks = function (n) { return n ? fpRp_(n) : '<span class="pd-kun">belum ada</span>'; };
  const kotak = function (v, sebut, n) { return f.baca ? '<b class="pd-num">' + teks(n) + '</b>' : '<label class="fp-rp"><span>Rp</span><input aria-label="Harga per pcs ' + pdE_(sebut) + '" autocomplete="off" data-fp-harga="' + v + '" id="fp-h-' + v.replace("|", "-") + '" inputmode="decimal" placeholder="0" type="text"></label>'; };
  const baris = function (nama, isi) { return '<div class="fp-brs"><b>' + pdE_(nama) + '</b>' + isi + '</div>'; };
  let h;
  if (!D.warna.length) h = '<p class="fp-kos">Belum ada warna yang diisi.</p>';
  else if (f.sama) h = banyak ? D.produk.map(function (p, i) { return p.warna.length ? baris(p.nama, kotak(i + "|s", p.nama, p.warna[0].harga)) : ""; }).join("") : f.baca ? baris("Semua warna", kotak("0|s", "", D.warna[0].harga)) : '<div class="fp-dlm">' + kotak("0|s", "", D.warna[0].harga) + '</div>';
  else h = D.produk.map(function (p, i) { return (banyak && p.warna.length ? '<p class="fp-sub">' + pdE_(p.nama) + '</p>' : "") + p.warna.map(function (w, j) { return baris(w.nama || "(tanpa nama)", kotak(i + "|" + j, w.nama, w.harga)); }).join(""); }).join("");
  return fpWrh_("Harga per pcs", warnaBanyak && !f.baca ? fpTaut_(f.sama ? "Beda per warna" : banyak ? "Samakan per produk" : "Samakan semua", "fpOmSama") : "") + h;
}
function fpOmWarna_(D) {
  const banyak = D.produk.length > 1;
  return D.produk.map(function (p) {
    return (banyak ? '<p class="fp-sub">' + pdE_(p.nama) + '<span class="pd-num">' + pdN_(p.jumlah) + ' pcs</span></p>' : "") + (p.warna.length ? p.warna.map(function (w) {
      return '<div class="fp-brs"><div><b>' + (pdE_(w.nama) || "(tanpa nama)") + '</b><small>' + (w.rinci.map(pdE_).join(" &#183; ") || '<span class="pd-kun">belum ada jumlahnya</span>') + '</small>' + (w.kode.length ? '<small>Kain: ' + w.kode.map(pdE_).join(", ") + '</small>' : "") + '</div><b class="pd-num">' + pdN_(w.jumlah) + '</b></div>';
    }).join("") : '<p class="fp-kos">Warna belum diisi.</p>');
  }).join("") || '<p class="fp-kos">Belum ada produk yang diisi.</p>';
}
function fpOmRinci_(f, D) {
  const g = f.g, iso = document.getElementById("om-proofing-target").value, t = pdTarget_(iso), kirim = ofrBacaKirim_(f.ov), ms = Date.parse(g.waktuDiajukan), oleh = pdT_(g.diajukanOleh);
  const tgl = isNaN(ms) ? "" : new Date(ms + 7 * 3600000).toISOString().slice(0, 10), lewat = /^\(klien login/.test(oleh) ? "lewat Portal Klien" : /^\(rencana jadwal/.test(oleh) ? "dari rencana jadwal" : oleh === "(belum login)" ? "lewat Form Order, tanpa masuk akun" : /^\(Google: /.test(oleh) ? "lewat Form Order, masuk dengan Google" : "lewat Form Order";
  const angka = function (n) { return Number(n).toLocaleString("id-ID", { maximumFractionDigits: 3 }); }, bagi = function (q) { return Object.keys(q || {}).filter(function (s) { return pdT_(q[s]) !== "" && Number(q[s]) !== 0; }).map(function (s) { return pdE_(s) + " " + pdE_(String(q[s]).replace(".", ",")); }).join(" &#183; "); };
  const baris = function (a) { return a.filter(Boolean).map(function (x) { return '<span class="fp-li">' + x + '</span>'; }).join(""); };
  f.foto = [];
  let h = '<dl class="fp-dd">' + fpDd_("Target kirim", kirim.tanggal ? pdE_(kirim.tanggal) + ' <small' + (t.w ? ' class="' + t.w + '"' : "") + '>' + t.t + '</small>' : '<span class="pd-kun">belum diisi</span>') +
    fpDd_("Kirim bertahap", baris(kirim.tahap.map(function (x) { return [ofrTanggal_(x.tanggal), x.qty ? pdN_(x.qty) + " pcs" : "", x.keterangan].filter(Boolean).map(pdE_).join(", "); }))) +
    fpDd_("Kain dari klien", baris(kirim.titip.map(function (x) { return pdE_([x.nama, x.warna, x.jumlah ? angka(x.jumlah) + " " + x.satuan : ""].filter(Boolean).join(" ")); }))) +
    fpDd_("Diajukan", (pdTgl_(tgl) || "-") + ' <small>' + lewat + '</small>') + fpDd_("Nomor", pdE_(g.idOrderRequest)) + fpDd_("Catatan klien", pdE_(kirim.pesan));
  const ada = { foto: false, kain: false, aksesoris: false, chart: false };
  D.produk.forEach(function (p) {
    const k = p.kartu, foto = Array.from(k.querySelectorAll(".of-f-fotolama .of-foto-item")).map(function (x, i) { return { url: x.dataset.url || "", nama: p.nama + ", foto desain", pendek: "Foto " + (i + 1) }; }).filter(function (x) { return x.url; });
    const kain = ofBacaKomposisi_(k).filter(function (x) { return x.nama; }), aks = ofBacaAksesoris_(k).filter(function (x) { return x.nama; }), chart = ofBacaSizeChart_(k).filter(function (x) { return x.nama; });
    const isi = fpDd_("Foto desain", foto.length ? '<span class="fp-fts">' + fpFotoKecil_(foto, f.foto.length) + '</span>' : "") + fpDd_("Catatan model", pdE_(p.status.catatan)) +
      fpDd_("Kain", baris(kain.map(function (x) { const s = bagi(x.perSize); return pdE_(x.nama) + (Number(x.konsumsi) ? " " + angka(x.konsumsi) + " " + pdE_(x.satuan) : "") + (s ? "<small>" + s + "</small>" : ""); }))) +
      fpDd_("Aksesoris", baris(aks.map(function (x) { return pdE_(x.nama) + (Number(x.qtyPerPcs) ? " " + angka(x.qtyPerPcs) + " " + pdE_(x.satuan) : "") + (x.keterangan ? "<small>" + pdE_(x.keterangan) + "</small>" : ""); }))) +
      fpDd_("Size chart", baris(chart.map(function (x) { return pdE_(x.nama) + "<small>" + bagi(x.perSize) + "</small>"; })));
    f.foto = f.foto.concat(foto); ada.foto = ada.foto || foto.length > 0; ada.kain = ada.kain || kain.length > 0; ada.aksesoris = ada.aksesoris || aks.length > 0; ada.chart = ada.chart || chart.length > 0;
    if (isi) h += (D.produk.length > 1 ? '</dl><p class="fp-sub">' + pdE_(p.nama) + '</p><dl class="fp-dd">' : "") + isi;
  });
  const lampiran = pdT_(g.urlFileLainnya).split(";").map(pdT_).filter(Boolean).map(function (u, i) { return { url: u, nama: "File lain " + (i + 1), pendek: "File " + (i + 1) }; });
  h += fpDd_("File lain", lampiran.length ? '<span class="fp-fts">' + fpFotoKecil_(lampiran, f.foto.length) + '</span>' : "") + '</dl>'; f.foto = f.foto.concat(lampiran);
  const kos = [ada.foto ? "" : "foto desain", ada.kain ? "" : "kain", ada.aksesoris ? "" : "aksesoris", ada.chart ? "" : "size chart", kirim.tahap.length ? "" : "kirim bertahap", kirim.pesan ? "" : "catatan"].filter(Boolean);
  return fpBlok_("Rincian", f.baru || f.baca ? "" : fpTaut_("Ubah", "fpOmUbah", "rinci", "rincian"), h + (kos.length ? '<p class="fp-kos">Tidak diisi klien: ' + kos.join(", ") + '</p>' : ""));
}
function fpOmKaki_(f, D) {
  const kirim = function (di, teks, aksi, v, kls, mati) { return fpBtn_(f.sibuk && f.di === di ? f.sibuk : teks, aksi, v, kls, mati || f.sibuk); };
  if (f.mode === "jadi") { const n = fpOmLanjutId_(f); return '<div class="fp-kaki">' + (n ? fpBtn_("Tutup", "fpOmTutup") + fpBtn_("Pengajuan berikutnya", "fpOmLanjut", n, "pd-ut") : fpBtn_("Selesai", "fpOmTutup", "", "pd-ut")) + '</div>'; }
  if (f.tanya === "harga") return '<div class="fp-kaki fp-tny"><p>' + (D.kosong.length === D.warna.length ? "Harga belum diisi." : D.kosong.length + " warna belum ada harganya: " + pdE_(D.kosong.map(function (w) { return w.nama; }).join(", ")) + ".") + '</p>' + fpBtn_("Isi harga", "fpOmIsiHarga", "", "pd-ut") + kirim("setuju", "Setujui tanpa harga", "fpOmSetuju", "tanpa") + '</div>';
  if (f.tanya === "tolak") return '<div class="fp-kaki fp-tny"><p>Tolak pengajuan ini?</p><label class="pd-fl"><span>Alasan, dibaca klien di portal (boleh kosong)</span><input autocomplete="off" data-fp-isi="alasan" id="fp-om-alasan" maxlength="300" type="text"></label>' + fpBtn_("Batal", "fpOmTanya", "", "", f.sibuk) + kirim("tolak", "Tolak", "fpOmTolak", "", "fp-mr") + '</div>';
  if (f.tanya === "hapus") return '<div class="fp-kaki fp-tny"><p>Hapus pengajuan ini untuk selamanya?</p>' + fpBtn_("Batal", "fpOmTanya", "", "", f.sibuk) + kirim("hapus", "Hapus", "fpOmHapus", "", "fp-mr") + '</div>';
  if (f.baca) {
    const po = pdT_(f.g.idPurchaseOrderHasil), tolak = pdT_(f.g.status) === "Ditolak";
    return '<div class="fp-tot"><div><b>' + (f.g.status === "Disetujui" ? "Sudah jadi PO" : pdE_(f.g.status)) + '</b><br>' + (po ? pdE_(po) : pdT_(f.g.catatanAdmin) ? (tolak ? "Alasan: " : "") + pdE_(f.g.catatanAdmin) : tolak ? "tanpa alasan" : "") + '</div>' + (po ? fpBtn_("Lihat order", "fpOmLihat", po) : "") + '</div>';
  }
  return '<div class="fp-tot"><div><b class="pd-num">' + pdN_(D.pcs) + ' pcs</b><br><span class="pd-num">' + (D.nilai ? fpRp_(D.nilai) : "harga belum diisi") + '</span></div>' + kirim("setuju", "Setujui order", "fpOmSetuju", "", "pd-ut", f.baru) + '</div>';
}
function fpOmHasil_(f) {
  const h = f.hasil, j = h.janji, b = (j && j.bahan) || {}, kurang = b.kurang || [], catatan = ((j && j.catatan) || []).filter(function (t) { return !/^\d+ bahan kurang;/.test(t); }), u = encodeURIComponent(f.g.idOrderRequest), cetak = function (jenis, teks) { return '<a class="pd-btn" href="/p/cetak.html?jenis=' + jenis + '&amp;id=' + u + '" target="_blank" rel="noopener">' + teks + '</a>'; };
  return fpSelesai_("Jadi PO " + pdE_(h.po), pdN_(h.pcs) + " pcs, " + (h.nilai ? fpRp_(h.nilai) : "harga menyusul") + (h.nilai && h.kosong ? " (" + h.kosong + " warna harganya menyusul)" : "") + ". Pengajuan ini pindah ke tab Order.", cetak("spk", "Cetak SPK") + cetak("konfirmasiorder", "Cetak konfirmasi")) +
    (h.kredit ? '<p class="pd-cttn pd-kotak">Batas kredit diabaikan: ' + pdE_(h.kredit) + '</p>' : "") +
    (j ? fpBlok_("Perkiraan selesai", j.sanggup === true ? '<span>masih sempat</span>' : j.sanggup === false ? '<span class="pd-mrh">lewat tanggal kirim</span>' : "", '<dl class="fp-dd">' +
      fpDd_("Selesai", j.janjiSelesai ? (j.akurasi ? "paling cepat " : "") + pdE_(spJanjiTgl_(j.janjiSelesai)) + (b.geserHariKerja ? '<small class="fp-li">tanpa menunggu bahan ' + pdE_(spJanjiTgl_(j.estimasiProduksi)) + '</small>' : "") : "belum bisa dikira") +
      fpDd_("Bahan", b.lengkap ? "lengkap" : kurang.length + " kurang, tiba " + (pdE_(spJanjiTgl_(b.tanggalBahanTiba)) || "belum diketahui") + kurang.slice(0, 5).map(function (k) { return '<small class="fp-li">' + pdE_([k.nama, k.kekurangan, k.satuan].filter(Boolean).join(" ")) + '</small>'; }).join("") + (kurang.length > 5 ? '<small class="fp-li">dan ' + (kurang.length - 5) + ' lagi</small>' : "")) +
      fpDd_("Tanggal kirim", pdE_(spJanjiTgl_(j.deadline)) || "belum diisi") + '</dl>' + (catatan.length ? '<p class="fp-kos">' + catatan.map(function (c) { return pdE_(spJanjiKalimat_(c)); }).join("<br>") + '</p>' : ""))
      : fpBlok_("Perkiraan selesai", "", h.janjiGalat ? '<p class="fp-kos">Belum bisa dihitung. ' + pdE_(h.janjiGalat) + ' ' + fpBtn_("Coba lagi", "fpOmJanji") + '</p>' : '<p class="fp-kos" role="status">Menghitung perkiraan selesai. Boleh ditutup, ordernya sudah jadi.</p>'));
}

/* ---------- "Ubah": form order yang sama, dengan kotak harga ---------- */

/** Kotak harga asli (type=number) tetap yang dibaca pengumpul isian; yang diketik orang wakilnya, berpemisah ribuan. */
function fpOmHargaForm_(f) {
  ofrKartu_(f.ov).forEach(function (k) {
    const blok = k.querySelectorAll(".of-warna-blok");
    blok.forEach(function (b, i) {
      const asli = b.querySelector(".of-f-harga"); if (!asli) return;
      let w = b.querySelector(".fp-f-harga");
      if (!w) {
        asli.hidden = true; asli.parentNode.append(ofrEl_('<label class="fp-rp"><span>Rp</span><input aria-label="Harga per pcs" autocomplete="off" class="fp-f-harga" inputmode="decimal" placeholder="harga per pcs" type="text"></label>'), ofrEl_('<button class="of-r-teks" data-pd="fpOmSalin" type="button">Samakan semua</button>'));
        w = b.querySelector(".fp-f-harga"); w.addEventListener("input", function () { fpRpKetik_(w); asli.value = w.value === "" ? "" : String(fpRpAngka_(w.value)); });
      }
      if (w !== document.activeElement) { const v = fpRpTampil_(asli.value); if (w.value !== v) w.value = v; }
      asli.parentNode.lastElementChild.hidden = i > 0 || blok.length < 2 || !Number(asli.value);
    });
    if (!k.querySelector(".of-r-pernah") && k.querySelector(".of-r-lipatan")) { k.querySelector(".of-r-lipatan").appendChild(ofrLipat_("pernah", "Isi dari artikel tersimpan", [ofrEl_('<div class="of-r-pernah"></div>')])); ofrPernah_(k, true); }   // produk yang artikelnya sudah terisi
  });
}
function fpOmUbah_(ke) {
  const f = fpOm_(); if (!f || f.sibuk || f.baru || f.baca) return;
  f.masuk = { sidik: ofrSidik_(f.ov), harga: fpOmHargaKini_(f) }; f.lain = false; f.tanya = ""; f.pesan = null; f.mode = "ubah"; fpOmGalatForm_("");
  fpOmGambar_();
  const bd = f.ov.querySelector(".lp-edit-modal-body"); bd.scrollTop = 0;
  if (ke === "warna" && f.D.produk.length) ofrTuju_(f.ov, f.D.produk[0].kartu.querySelector(".of-warna-wrap"), true);
  f.ov.querySelector(".lp-edit-close").focus({ preventScroll: true });
}
function fpOmHargaKini_(f) { const h = {}; f.ov.querySelectorAll(".of-warna-blok[data-idbaris]").forEach(function (b) { const x = b.querySelector(".of-f-harga"); if (x) h[b.dataset.idbaris] = x.value; }); return h; }
function fpOmGalatForm_(teks) { const e = document.getElementById("om-proofing-galat"); e.textContent = teks; e.classList.toggle("hidden", !teks); }
function fpOmBatalUbah_() {
  const f = fpOm_(); if (!f || f.sibuk) return;
  const pulang = function () { f.mode = "lembar"; fpOmGambar_(); f.ov.querySelector(".fp-md").focus({ preventScroll: true }); };
  if (ofrSidik_(f.ov) === f.masuk.sidik) return pulang();
  rjdKartu_({ id: "fp-om-buang", judul: "Buang perubahan?", ket: "Yang baru kamu ubah di form ini belum disimpan dan akan hilang.", isian: [], tombol: "Buang perubahan", bahaya: true, tidak: "Kembali ke form", kirim: function () {
    const harga = f.masuk.harga, n = fpOmBangun_(f.g.idOrderRequest);   // dibangun ulang dari data server, lalu harga yang tadi diketik di lembar dikembalikan
    if (n) { n.ov.querySelectorAll(".of-warna-blok[data-idbaris]").forEach(function (b) { const x = b.querySelector(".of-f-harga"); if (x && harga[b.dataset.idbaris] !== undefined) x.value = harga[b.dataset.idbaris]; }); n.sama = f.sama; ofrSegar_(n.ov); }
    return Promise.resolve(true);
  } });
}
/** Lembar yang sama dibangun ulang dari OM_DAFTAR. null = pengajuannya sudah tidak ada di daftar. */
function fpOmBangun_(id) {
  let i = -1; (window.OM_DAFTAR || []).forEach(function (g, n) { if (g.idOrderRequest === id) i = n; });
  omTutupModalProofing(); if (i < 0) return null;
  FP_OM_DIAM = true; try { omBukaModalProofing(i); } finally { FP_OM_DIAM = false; }
  return fpOm_();
}

/* ---------- mengirim ---------- */

/** Rute pengajuan memakai medan di tingkat atas, bukan "payload" (bedanya dengan pdKirim_). Jawabannya sama: { h } | { teks } | { teks, putus }. */
function fpOmKirim_(isi) {
  return fetch(OM_KONF.api, { method: "POST", body: JSON.stringify(Object.assign({ idToken: SP_ID_TOKEN }, isi)) })
    .then(function (r) { return r.json(); }, spTandaiJaringan_)
    .then(function (h) { return h && h.success ? { h: h } : { teks: (h && h.error) || "Ditolak server tanpa keterangan." }; }, function (e) { return { teks: spPesanGalat_(e, "Kiriman"), putus: !!(e && e.spJaringan) }; });
}
/** Daftar diambil lagi -> { g } (g kosong = pengajuannya sudah tidak ada) | { gagal: true }. */
function fpOmSegar_(id) {
  const lama = window.OM_DAFTAR;
  return Promise.resolve(omRender_()).then(function () { return window.OM_DAFTAR === lama ? { gagal: true } : { g: (window.OM_DAFTAR || []).filter(function (g) { return g.idOrderRequest === id; })[0] }; });
}
function fpOmMulai_(f, di, teks) { f.di = di; f.sibuk = teks; f.pesan = null; f.lain = false; fpOmGambar_(); }
/** Gagal: sebabnya di lembar (atau di form, kalau itu yang terbuka). Lembarnya sudah ditutup = kartu kabar, supaya tidak hilang. */
function fpOmGagal_(f, judul, teks) {
  f.sibuk = ""; f.di = "";
  if (fpOm_() !== f) { if (!document.getElementById("rjd-sesi-habis")) pdKabarTetap_(judul, teks); return; }
  if (f.mode === "ubah") { fpOmKunciForm_(f, false); fpOmGalatForm_(teks); } else f.pesan = { t: teks, galat: true };
  fpOmGambar_();
}
/** Semua isian form dikirim (rewriteOrderRequest menulis ulang pengajuannya utuh) -> { ok } | { teks } | { kurang } */
function fpOmSimpan_(f) {
  if (!ofrLengkap_(f.ov)) {
    if (f.mode !== "ubah") { f.sibuk = ""; fpOmUbah_(""); }   // yang kurang hanya bisa diisi di form
    f.ov.querySelector(".of-r-kurang").scrollIntoView({ block: "center" }); return Promise.resolve({ kurang: true });
  }
  const id = f.g.idOrderRequest, lama = {}; (f.g.items || []).forEach(function (it) { lama[it.idBaris] = Number(it.harga) || 0; });
  return ofKumpulkanItemsAsync("om-proofing-items").then(function (items) {
    items.forEach(function (it) { if (pdT_(it.harga) === "" && lama[it.idBaris]) it.harga = "0"; });   // harga yang sengaja dikosongkan: kiriman kosong dibaca server "pakai harga lama"
    return ofBacaBanyakFileSebagaiBase64_(document.getElementById("om-proofing-file").files).then(function (berkas) {
      return fpOmKirim_({ action: "rewriteOrderRequest", idOrderRequest: id, payload: { targetTanggalKirim: document.getElementById("om-proofing-target").value, jadwalKirim: ofKumpulkanJadwalKirim_("om-proofing-jadwal"), kainDariKlien: ofKumpulkanKainKlien_("om-proofing-kaink"),
        catatanKlien: document.getElementById("om-proofing-catatan-klien").value.trim(), items: items, fileLainnyaList: berkas } });
    });
  }, function (e) { return { teks: (e && e.message) || "Gagal membaca file." }; }).then(function (r) {
    if (r.h) { f.tersimpan = true; return { ok: true }; }
    return { teks: r.putus ? "Jawaban server tidak sampai, jadi belum pasti tersimpan. Isiannya masih di sini: simpan sekali lagi, tidak akan tercatat dua kali." : r.teks };
  }).catch(function (e) { return { teks: (e && e.message) || "Gagal membaca file." }; });
}
/** Sesudah tersimpan, ID baris dan alamat foto di server berganti: lembarnya dibangun ulang dari data yang baru, bukan dari isian lama. */
function fpOmUlang_(f, teks, galat) {
  return fpOmSegar_(f.g.idOrderRequest).then(function (s) {
    if (fpOm_() !== f) { if (galat) pdKabarTetap_("Belum disetujui", teks); else pdKabar_(teks); return null; }
    if (s.gagal) {
      if (!f.tersimpan) { fpOmGagal_(f, "", teks); return null; }
      omTutupModalProofing(); pdKabarTetap_(galat ? "Belum disetujui" : "Sudah tersimpan", teks + " Daftar pengajuan gagal dimuat ulang, jadi lembarnya ditutup. Muat ulang halaman sebelum melanjutkan."); return null;
    }
    const n = fpOmBangun_(f.g.idOrderRequest); if (!n) { pdKabarTetap_("Pengajuan ini sudah tidak ada", teks); return null; }
    n.pesan = { t: teks, galat: !!galat }; fpOmGambar_(); return n;
  });
}
function fpOmSimpanHarga_() {
  const f = fpOm_(); if (!f || f.sibuk || f.baru || f.baca || !pdSesi_()) return;
  fpOmMulai_(f, "harga", "Menyimpan...");
  fpOmSimpan_(f).then(function (r) { if (r.kurang) return; if (!r.ok) return fpOmGagal_(f, "Harga belum tersimpan", r.teks); return fpOmUlang_(f, "Harga tersimpan."); });
}
function fpOmKunciForm_(f, ya) { const b = document.getElementById("om-simpan-btn"); b.disabled = ya; b.textContent = ya ? "Menyimpan..." : "Simpan perubahan"; f.ov.querySelector(".lp-edit-modal-body").inert = ya; f.ov.querySelector(".lp-edit-cancel").disabled = ya; }
function fpOmSimpanUbah_() {
  const f = fpOm_(); if (!f || f.sibuk || f.mode !== "ubah" || !pdSesi_()) return;
  if (ofrSidik_(f.ov) === f.ov.__ofr.awal) { f.mode = "lembar"; fpOmGambar_(); return; }   // tidak ada yang berubah: tidak ada yang dikirim
  f.sibuk = "Menyimpan..."; f.di = "ubah"; fpOmGalatForm_(""); fpOmKunciForm_(f, true);
  fpOmSimpan_(f).then(function (r) { if (r.ok) return fpOmUlang_(f, "Perubahan tersimpan."); fpOmGagal_(f, "Perubahan belum tersimpan", r.teks || ""); });
}
/** Yang belum tersimpan disimpan dulu. PO dibuat server dari harga yang tersimpan, bukan dari yang tampil di layar. */
function fpOmSetuju_(cara) {
  const f = fpOm_(); if (!f || f.sibuk || f.baru || f.baca || f.mode !== "lembar") return;
  if (f.D.kosong.length && cara !== "tanpa") { f.tanya = "harga"; f.pesan = null; f.lain = false; fpOmGambar_(); return; }
  if (!pdSesi_()) return;
  const simpan = fpOmBerubah_(f), judul = "Order belum disetujui"; f.tanya = "";
  fpOmMulai_(f, "setuju", simpan ? "Menyimpan harga..." : "Menyetujui...");
  (simpan ? fpOmSimpan_(f) : Promise.resolve({ ok: true })).then(function (r) {
    if (r.kurang) return;
    if (!r.ok) return fpOmGagal_(f, judul, "Belum disetujui, karena harganya belum tersimpan. " + r.teks);
    fpOmMulai_(f, "setuju", "Menyetujui...");
    let sebab = null;
    return omApproveKirim_(f.g.idOrderRequest, { lapor: function (t, putus) { sebab = { t: t, putus: putus }; return true; } }).then(function () {
      if (FP_OM_JADI === f.g.idOrderRequest) return;
      const belum = function (t) { return simpan ? fpOmUlang_(f, "Harganya sudah tersimpan. " + t, true) : fpOmGagal_(f, judul, t); };
      if (!sebab) return belum("Belum disetujui: batas kredit klien ini terlampaui.");   // kartu batas kredit sedang terbuka di atasnya
      if (!sebab.putus) return belum("Belum disetujui. " + sebab.t);
      return fpOmSegar_(f.g.idOrderRequest).then(function (s) {   // jawabannya hilang di jalan: ditanya dulu, jangan menyuruh menebak
        if (s.g && s.g.status === "Disetujui") return void fpOmJadi_(f.g.idOrderRequest, { idPurchaseOrder: s.g.idPurchaseOrderHasil });
        return belum(s.gagal ? "Jawaban server tidak sampai, jadi belum pasti disetujui. Setujui sekali lagi: PO-nya tidak akan dobel." : "Jawaban server tidak sampai. Sudah diperiksa: pengajuan ini belum jadi PO. Coba setujui lagi.");
      });
    });
  }).catch(function (e) { fpOmGagal_(f, judul, "Ada yang gagal di halaman ini: " + ((e && e.message) || e) + ". Muat ulang halaman, lalu lihat apakah pengajuannya sudah jadi PO."); });
}
/** Perkiraan selesai PO yang baru jadi. Diminta sesudah hasilnya tampil: hitungannya bisa setengah menit dan ordernya tidak menunggu itu. */
function fpOmJanji_(f) {
  const h = f.hasil; h.janjiGalat = "";
  spMrpKirim_("getJanjiLeadTime", { idPurchaseOrder: h.po }).then(function (j) { h.janji = j; }, function (e) { h.janjiGalat = spJanjiSebab_(e); }).then(function () { if (fpOm_() === f && f.hasil === h) fpOmGambar_(); });
}
/** Dipanggil omApproveKirim_ begitu server menjawab PO-nya, juga lewat kartu batas kredit. true = hasilnya sudah ditampilkan di sini. */
function fpOmJadi_(id, data) {
  if (!FP_ADA) return false;
  const f = fpOm_(), po = pdT_(data.idPurchaseOrder); FP_OM_JADI = id; spMuatDaftarPO();   // order barunya harus sudah ada di tab Order
  if (!f || f.g.idOrderRequest !== id) { pdKabarTetap_("Jadi PO " + po, "Pengajuan " + id + " sudah disetujui dan pindah ke tab Order."); return true; }
  const D = fpOmData_(f);
  f.hasil = { po: po, pcs: D.pcs, nilai: D.nilai, kosong: D.kosong.length, kredit: pdT_(data.kreditDiabaikan), janji: data.janji || null, janjiGalat: pdT_(data.janjiGalat) };
  f.mode = "jadi"; f.sibuk = ""; f.di = ""; f.tanya = ""; f.lain = false; f.pesan = null; f.ov.__ofr.awal = ofrSidik_(f.ov);
  if (!f.hasil.janji) fpOmJanji_(f);
  fpOmGambar_(); f.ov.querySelector(".fp-bd").scrollTop = 0; f.ov.querySelector(".fp-md").focus({ preventScroll: true });
  return true;
}
function fpOmTerima_() {
  const f = fpOm_(); if (!f || !f.baru || f.sibuk) return;
  const id = f.g.idOrderRequest, k = f.klien, c = f.cocok, x = fpOmCocokAmbil_(f), salah = function (t) { f.pesan = { t: t, galat: true }; fpOmGambar_(); };
  if (!x && c.pilih !== "baru") return salah("Pilih dulu klien ini siapa.");
  if (!x && !pdT_(k.nama)) { fpOmBetulkan_(); return salah("Isi dulu nama kliennya."); }
  if (!pdSesi_()) return;
  const wa = !!(x && x.waKosong && c.wa && pdT_(k.tlp)), portal = !!(x && c.portal && c.d.emailGoogle && !c.d.emailMilik && !x.emailPenuh);
  fpOmMulai_(f, "klien", "Menyimpan...");
  const jadi = function (h, ragu) {
    const nama = x ? pdT_(h.namaKlien) || x.nama : pdT_(k.nama), idKlien = pdT_(h.idKlien);
    Object.assign(f.g, { status: "Pending", namaKlien: nama, idKlien: idKlien || f.g.idKlien }); if (x) f.g.tipeKlien = "Existing";
    f.baru = false; f.betulkan = false; f.sibuk = ""; f.di = "";
    const tahu = !ragu && !h.sudahTercatat, teks = x ? ["Order ini dicatat ke " + nama + "."].concat(!tahu && (wa || portal) ? "Lihat Profil Klien untuk memastikan " + (wa && portal ? "WhatsApp dan emailnya" : wa ? "WhatsApp-nya" : "emailnya") + " ikut tersimpan." : [wa ? h.waTersimpan ? "WhatsApp-nya tersimpan." : "WhatsApp-nya tidak disimpan, karena barusan sudah diisi nomor lain." : "", portal && h.portalDibuka ? c.d.emailGoogle + " sekarang bisa masuk Portal Klien." : ""]).filter(Boolean).join(" ")
      : nama + " tercatat sebagai klien baru" + (idKlien && idKlien !== nama ? ", " + idKlien : "") + ".";
    if (fpOm_() === f) { f.pesan = { t: teks + " Ordernya sudah bisa disetujui." }; ofMuatMasterArtikel_(f.g.idKlien || null, OM_KONF); fpOmGambar_(); f.ov.querySelector(".fp-md").focus({ preventScroll: true }); } else pdKabar_(teks);
    omRender_();
  };
  const isi = { action: "verifyKlienBaruRequest", idOrderRequest: id, disetujui: true, dataKlienFinal: { nama: pdT_(k.nama), kontakPerson: pdT_(k.kontak), nomorTelepon: pdT_(k.tlp), email1: pdT_(k.email) } };
  if (x) isi.sambung = { idKlien: x.id, simpanWa: wa, izinkanPortal: portal };
  fpOmKirim_(isi).then(function (r) {
    if (r.h) return jadi(r.h);
    if (!r.putus) return fpOmGagal_(f, "Klien belum tercatat", r.teks);
    return fpOmSegar_(id).then(function (s) {   // jawabannya hilang di jalan: dilihat dulu, tercatat ke siapa
      const kini = s.g && s.g.status === "Pending" ? pdT_(s.g.idKlien) : "", disambung = !!s.g && s.g.tipeKlien === "Existing";
      if (kini && (x ? kini === x.id : !disambung)) return jadi({ idKlien: kini }, true);
      fpOmGagal_(f, "Klien belum tercatat", kini ? "Pengajuan ini sudah dicatat ke klien " + kini + ", mungkin oleh staf lain. Tutup lembar ini, lalu buka lagi." : s.gagal ? "Jawaban server tidak sampai, jadi belum pasti tercatat. Coba sekali lagi: tidak akan tercatat dua kali." : "Jawaban server tidak sampai. Sudah diperiksa: pengajuan ini belum tercatat. Coba lagi.");
    });
  });
}
function fpOmBetulkan_() {
  const f = fpOm_(); if (!f || f.sibuk) return; f.betulkan = true; f.pesan = null; fpOmGambar_();
  const p = document.getElementById("fp-om-k-nama"); if (p) p.focus();
}
/** Tolak dan Hapus: sama bentuknya. beres(g) = benar kalau daftar terbaru membuktikan perbuatannya sudah terjadi. */
function fpOmAkhiri_(di, sedang, isi, judul, beres, kabar) {
  const f = fpOm_(); if (!f || f.sibuk || !pdSesi_()) return;
  const id = f.g.idOrderRequest, selesai = function (h) { if (fpOm_() === f) omTutupModalProofing(); kabar(h); };
  fpOmMulai_(f, di, sedang);
  fpOmKirim_(Object.assign({ idOrderRequest: id }, isi)).then(function (r) {
    if (r.h) { omRender_(); return selesai(r.h); }
    if (!r.putus) return fpOmGagal_(f, judul, r.teks);
    return fpOmSegar_(id).then(function (s) { if (!s.gagal && beres(s.g)) return selesai({}); fpOmGagal_(f, judul, s.gagal ? "Jawaban server tidak sampai, jadi belum pasti. Muat ulang halaman sebelum mencoba lagi." : "Jawaban server tidak sampai. Sudah diperiksa: pengajuannya belum berubah. Coba lagi."); });
  });
}
function fpOmLanjutId_(f) { const a = pdData_("ajuan").baris.filter(function (x) { return x.id !== f.g.idOrderRequest; }).sort(pdUrut_); return a.length ? a[0].id : ""; }
function fpOmTutup_() { const f = fpOm_(); if (f && f.sibuk) { omTutupModalProofing(); return; } ofrTutupTanya_("om-proofing-overlay", omTutupModalProofing); }

Object.assign(FP_AKSI, {
  fpOmTutup: fpOmTutup_, fpOmJanji: function () { const f = fpOm_(); if (f && f.hasil) { fpOmJanji_(f); fpOmGambar_(); } }, fpOmUbah: fpOmUbah_, fpOmBatalUbah: fpOmBatalUbah_, fpOmSimpanUbah: fpOmSimpanUbah_, fpOmSimpanHarga: fpOmSimpanHarga_, fpOmSetuju: fpOmSetuju_, fpOmTerima: fpOmTerima_, fpOmBetulkan: fpOmBetulkan_,
  fpOmCocok: function () { const f = fpOm_(); if (!f || f.sibuk || !f.baru) return; fpOmCocokMuat_(f); fpOmGambar_(); },
  fpOmCari: function (v) { const f = fpOm_(); if (!f || f.sibuk) return; Object.assign(f.cocok, { cari: v ? "" : null, pilih: "", portal: false }); f.pesan = null; fpOmGambar_(); const t = document.getElementById("fp-om-cari"); if (t) t.focus(); },
  fpOmLain: function () { const f = fpOm_(); if (!f || f.sibuk) return; f.lain = !f.lain; fpOmGambar_(); const b = f.ov.querySelector('[data-pd="fpOmLain"]'); if (b) b.focus({ preventScroll: true }); },
  fpOmTanya: function (v) { const f = fpOm_(); if (!f || f.sibuk) return; f.tanya = v; f.lain = false; f.pesan = null; fpOmGambar_(); const t = document.getElementById("fp-om-alasan"); if (t) t.focus(); },
  fpOmSama: function () {
    const f = fpOm_(); if (!f || f.sibuk) return;
    if (!f.sama) f.D.produk.forEach(function (p) { const h = p.warna.filter(function (w) { return w.harga; })[0]; if (h) p.warna.forEach(function (w) { w.kotak.value = String(h.harga); }); });
    f.sama = !f.sama; ofrSegar_(f.ov);
  },
  fpOmSalin: function () { const f = fpOm_(), b = document.activeElement && document.activeElement.closest(".of-item-card"), k = b || (f && f.ov.__ofr.aktif); if (!f || f.sibuk || !k) return; const h = k.querySelectorAll(".of-f-harga"); h.forEach(function (x) { x.value = h[0].value; }); ofrSegar_(f.ov); },
  fpOmIsiHarga: function () { const f = fpOm_(); if (!f) return; f.tanya = ""; fpOmGambar_(); const t = Array.from(f.ov.querySelectorAll("[data-fp-harga]")).filter(function (x) { return !fpRpAngka_(x.value); })[0]; if (t) { t.focus({ preventScroll: true }); t.scrollIntoView({ block: "center" }); } },
  fpOmTolak: function () { const f = fpOm_(); if (f) fpOmAkhiri_("tolak", "Menolak...", { action: "rejectOrderRequest", alasan: pdT_(f.alasan) }, "Pengajuan belum ditolak", function (g) { return !!g && g.status === "Ditolak"; }, function () { pdKabar_("Pengajuan " + f.g.idOrderRequest + " ditolak."); }); },
  fpOmHapus: function () { const f = fpOm_(); if (f) fpOmAkhiri_("hapus", "Menghapus...", { action: "hapusOrderRequest" }, "Pengajuan belum dihapus", function (g) { return !g; }, function (h) { const n = Number(h.jadwalDihapus) || 0; if (n) pdKabarTetap_("Pengajuan dihapus", n + " baris jadwal produksi milik pengajuan ini ikut dihapus dari halaman Jadwal."); else pdKabar_("Pengajuan " + f.g.idOrderRequest + " dihapus."); }); },
  fpOmLanjut: function (id) { omTutupModalProofing(); PD_AKSI.proof(id); },
  fpOmLihat: function (po) { omTutupModalProofing(); spSwitchTab("pdorder"); PD_AKSI.order(po); }
});
/** Escape menutup selapis demi selapis: menu, pertanyaan, form, lalu lembarnya. Dipasang di dokumen: sesudah latarnya diklik, kursornya di luar lembar. */
document.addEventListener("keydown", function (ev) {
  const f = ev.key === "Escape" && !ev.defaultPrevented ? fpOm_() : null; if (!f || document.querySelector("dialog[open]")) return;   // kartu di atasnya menutup dirinya sendiri
  ev.preventDefault();
  if (f.lain || f.tanya) { f.lain = false; f.tanya = ""; fpOmGambar_(); } else if (f.mode === "ubah") fpOmBatalUbah_(); else fpOmTutup_();
});
/** Cetakan dibuat server dari yang tersimpan: yang baru diketik belum ikut, jadi disebut dulu. */
document.addEventListener("click", function (ev) {
  const a = ev.target && ev.target.closest ? ev.target.closest('.fp-md .fp-mnu a[href^="/p/cetak.html"]') : null, f = a && fpOm_(); if (!f) return;
  f.lain = false;
  if (fpOmBerubah_(f)) { ev.preventDefault(); f.pesan = { t: "Harga yang baru diketik belum tersimpan, jadi belum ikut tercetak. Simpan dulu harganya." }; }
  setTimeout(fpOmGambar_, 0);
}, true);

/* ============================================================
 * 2. QC FINISHING
 * ============================================================
 * Checker hanya mencatat yang CACAT. Lolos per size, jumlah per nasib, dan keputusannya dihitung dari situ. Satu kartu = satu setoran, atau semua
 * setoran satu line. Sumbernya getSetoranBelumQC (PD_SUMBER.periksa): satu baris = satu warna di satu order, berisi setoran yang masih bersisa.
 *
 * Batas angkanya sama dengan submitInspeksiQC_ di server: sisa setoran itu, dan tidak melebihi sisa warnanya. "sisa" per size di server = setor
 * dikurangi LOLOS, jadi yang dulu afkir atau ditahan masih terhitung di sana. Kalau jumlah per size tidak sama dengan yang menunggu, isinya TIDAK
 * ditebak: kotaknya kosong dan checker yang mengisi.
 *
 * Keadaan kartu (m): x (baris pekerjaan), k (kunci setoran terpilih), line (hanya kalau setorannya tidak menyebut line), ganti, sebag (periksa sebagian),
 * bebas (size-nya beda dari catatan setoran: dikirim tanpa nomor setoran), isi ("p|S" = diperiksa, "c<id>|S" = cacat), ada (null | false | true),
 * c ([{ id, j, teks, n }]), buka (kartu cacat yang terbuka), cat, operator, pts ("" = ikut hitungan), kunci (idPermintaan), gantung (jawaban simpan
 * tidak sampai), jadi. */

const FP_NASIB = [["baik", "Sudah dibetulkan", "ikut lolos"], ["tahan", "Masih dibetulkan", "ditahan"], ["afkir", "Afkir", "tidak lolos"]];
const FP_PUTUS = ["Lolos", "Lolos Bersyarat", "Reject-Rework"];   // dari yang paling longgar, sama dengan QC_URUTAN_KEPUTUSAN di server
const FP_LAIN = "?";   // jenis cacat yang diketik sendiri
const FP_QC = { master: null, jalan: false, galat: "" };
const FP_DRAF = {};   // isian yang kartunya ditutup sebelum disimpan, per baris pekerjaan; hilang kalau halamannya dimuat ulang
const FP_PUTUS_JARING = "Jawaban server tidak sampai, jadi belum pasti tersimpan. Isiannya masih di sini: simpan sekali lagi, tidak akan tercatat dua kali.";

function fpAngka_(m, k) { return parseInt(m.isi[k], 10) || 0; }
function fpUkuranUrut_(a) {
  const u = function (s) { const i = LP_SIZE_ORDER_DIKENAL.indexOf(pdT_(s).toUpperCase()); return i < 0 ? 99 : i; };
  return a.slice().sort(function (x, y) { return u(x) - u(y) || pdT_(x).localeCompare(pdT_(y), "id", { numeric: true }); });
}
/** Kotak angka per size, berjajar. awal = awalan kuncinya di m.isi; bawah(z) = tulisan kecil di bawah kotaknya. */
function fpKisi_(awal, a, isi, sebut, bawah) {
  const n = a.length, hp = n <= 4 ? 4 : n === 5 ? 5 : n === 6 ? 3 : n <= 8 ? 4 : 5;
  return '<div class="fp-uk" style="--k:' + hp + ';--kl:' + (n <= 8 ? Math.max(n, 4) : 5) + ';--kk:' + (n === 5 ? 3 : Math.min(hp, 4)) + '">' + a.map(function (z, i) {
    const k = awal + "|" + z.s, b = bawah ? bawah(z) : "";
    return '<label><span>' + pdE_(z.s) + '</span><input aria-label="' + pdE_(sebut) + ' size ' + pdE_(z.s) + '" autocomplete="off" data-pd-qty="' + pdE_(k) + '" enterkeyhint="next" id="fp-k-' + pdE_(awal) + '-' + i + '" inputmode="numeric" maxlength="5" placeholder="0" type="text" value="' + pdE_(isi[k]) + '">' + (b ? '<small>' + b + '</small>' : "") + '</label>';
  }).join("") + '</div>';
}
/** Tanda merah di kotak yang perlu dibetulkan; kotaknya sendiri tidak digambar ulang. */
function fpMerah_(kunci) {
  document.querySelectorAll("#pd-ml [data-pd-qty]").forEach(function (i) { const le = kunci.indexOf(i.getAttribute("data-pd-qty")) !== -1 && pdT_(i.value) !== ""; i.classList.toggle("fp-le", le); if (le) i.setAttribute("aria-invalid", "true"); else i.removeAttribute("aria-invalid"); });
}
function fpPilihLine_(m) {
  return '<div><span class="pd-lbl">Line yang menjahit</span><div class="pd-seg pd-segl">' + (window.SP_DAFTAR_LINE || []).map(function (l) {
    return '<button aria-pressed="' + (pdT_(l.idLine) === m.line) + '" data-pd="fpQLine" data-v="' + pdE_(l.idLine) + '" type="button">' + pdE_(pdT_(l.namaLine || l.idLine).replace(/^line\s+/i, "")) + '</button>';
  }).join("") + '</div></div>';
}
function fpLihatSaja_(siapa) { return '<p class="pd-cttn pd-kotak">' + pdIkon_("kunci", 14) + ' Hanya bisa dilihat. Diisi bagian ' + siapa + '.</p>'; }
/** Menggambar ulang kartunya, lalu kursor ke kotak `id` di ketukan yang sama: iPhone hanya membuka papan ketik kalau fokusnya pindah di dalam ketukan. */
function fpGambar_(id) { pdMlGambar_(); const i = id ? document.getElementById(id) : null; if (i) { i.focus({ preventScroll: true }); i.scrollIntoView({ block: "nearest" }); } }
/** "261029/Dress Relia" di bawah judul "Dress Relia" cukup "261029". ID yang belakangnya bukan nama itu ditulis utuh. */
function fpNoPO_(po, nama) { const i = pdT_(po).indexOf("/"); return pdE_(i > 0 && pdT_(po).slice(i + 1).trim().toLowerCase() === pdT_(nama).toLowerCase() ? pdT_(po).slice(0, i) : po); }

function fpQMaster_() {
  if (FP_QC.master || FP_QC.jalan) return;
  FP_QC.jalan = true; FP_QC.galat = "";
  pdBaca_("getMasterQC", {}).then(function (d) { FP_QC.master = d; }, function (e) { FP_QC.galat = spPesanGalat_(e, "Daftar jenis cacat"); })
    .then(function () { FP_QC.jalan = false; const m = PD_ML; if (m && (m.j === "periksa" || m.j === "tahan" || (!m.sibuk && ((m.j === "setor" && m.ada) || (m.j === "potong" && m.jwb))))) pdMlGambar_(false, true); });   // "setor": pertanyaan QC Jahit di kartu setoran; "potong": cacat di kartu hasil potong
}
function fpQJenis_() { const p = FP_QC.master && FP_QC.master.jenisCacatPerTahap; return ((p && p.Finishing) || []).filter(function (j) { return !/^lain(nya)?$/i.test(pdT_(j)); }); }   // "Lainnya" milik kartu ini, dan menanyakan apa
function fpQBatas_() { const b = Number(FP_QC.master && FP_QC.master.batasToleransiDefect); return b > 0 ? b : 0.1; }
function fpQBaris_(id) { return pdData_("periksa").baris.filter(function (x) { return x.id === id; })[0] || null; }

/** Yang bisa dipilih -> [{ k, s: setoran | null, line, n: yang menunggu, maks: batas server }]. Setoran terlama dulu, lalu gabungan satu line (setorannya
 * lebih dari satu, atau tidak bernomor). Sisa line ikut membatasi n: QC yang dulu dicatat tanpa nomor setoran tidak mengurangi sisa setorannya. */
function fpQPilihan_(x) {
  const d = x.asli, P = d.perLine, st = (d.setoran || []).slice().sort(function (a, b) { return (pdT_(a.tanggal) || "9999").localeCompare(pdT_(b.tanggal) || "9999") || pdT_(a.idSetoran).localeCompare(pdT_(b.idSetoran)); });
  const semua = st.map(function (s) { const l = pdT_(s.idLine), maks = Math.min(Number(s.tersedia) || 0, x.pcs); return { k: "s|" + s.idSetoran, s: s, line: l, maks: maks, n: P && l ? Math.min(maks, Number(P[l]) || 0) : maks }; });
  const a = semua.filter(function (o) { return o.n > 0; });
  Object.keys(P || {}).forEach(function (l) { if (l && P[l] > 0 && st.filter(function (s) { return pdT_(s.idLine) === l; }).length !== 1) a.push({ k: "l|" + l, s: null, line: l, maks: x.pcs, n: Math.min(P[l], x.pcs) }); });
  return a.length ? a : semua.length ? semua.map(function (o) { o.n = o.maks; return o; }) : [{ k: "x", s: null, line: "", maks: x.pcs, n: x.pcs }];
}
function fpQDipilih_(m) { const a = fpQPilihan_(m.x); return a.filter(function (o) { return o.k === m.k; })[0] || a[0]; }
/** Size yang bisa diperiksa -> { a: [{ s, n }], pas, rinci }. n = yang tercatat di setorannya (null = tidak diketahui); pas = jumlahnya persis yang menunggu. */
function fpQUkuran_(m, o) {
  const d = m.x.asli, q = {}; let rinci = false;
  (o.s ? [o.s] : o.line ? (d.setoran || []).filter(function (s) { return pdT_(s.idLine) === o.line; }) : []).forEach(function (s) {
    Object.keys(s.perSize || {}).forEach(function (z) { const v = s.perSize[z]; if (Number(v.setor) > 0) rinci = true; q[z] = (q[z] || 0) + (Number(v.sisa) || 0); });
  });
  if (m.bebas) (d.ukuran || []).forEach(function (z) { if (q[z] === undefined) q[z] = 0; });
  const a = fpUkuranUrut_(Object.keys(q)).filter(function (z) { return m.bebas || q[z] > 0; }).map(function (z) { return { s: z, n: q[z] }; });
  if (rinci && a.length) return { a: a, rinci: true, pas: !m.bebas && fpJumlah_(a, function (z) { return z.n; }) === o.n };
  const umum = d.ukuran || [];   // gs @521: size yang dikenal warna ini
  return { a: fpUkuranUrut_(umum.length ? umum : (FP_QC.master && FP_QC.master.sizeKolom) || LP_SIZE_ORDER_DIKENAL).map(function (z) { return { s: z, n: null }; }), rinci: rinci, pas: false };
}
/** Semua angka kartu, dihitung dari yang diisi. salah = kalimat sebabnya, merah = kunci isian yang perlu dibetulkan. */
function fpQHitung_(m) {
  const o = fpQDipilih_(m), U = fpQUkuran_(m, o), buka = m.sebag || !U.pas;
  const H = { o: o, U: U, buka: buka, p: {}, per: {}, lolos: {}, n: 0, nLolos: 0, baik: 0, tahan: 0, afkir: 0, salah: "", merah: [] };
  U.a.forEach(function (z) { const v = buka ? fpAngka_(m, "p|" + z.s) : z.n; H.p[z.s] = H.lolos[z.s] = v; H.per[z.s] = 0; H.n += v; });
  if (m.ada) m.c.forEach(function (c) {
    U.a.forEach(function (z) { const v = fpAngka_(m, "c" + c.id + "|" + z.s); if (!v) return; H.per[z.s] += v; if (c.n) H[c.n] += v; if (c.n === "tahan" || c.n === "afkir") H.lolos[z.s] -= v; });
  });
  const salah = function (t, kunci) { if (!H.salah) { H.salah = t; H.merah = kunci; } };
  U.a.forEach(function (z) { if (o.s && z.n !== null && !m.bebas && H.p[z.s] > z.n) salah("Size " + z.s + " yang diperiksa " + pdN_(H.p[z.s]) + ", padahal di setorannya " + pdN_(z.n) + ".", ["p|" + z.s]); });
  if (H.n > o.maks) salah("Yang diperiksa " + pdN_(H.n) + " pcs, padahal yang menunggu " + pdN_(o.maks) + ".", U.a.map(function (z) { return "p|" + z.s; }));
  U.a.forEach(function (z) { if (H.per[z.s] > H.p[z.s]) salah("Cacat size " + z.s + " ada " + pdN_(H.per[z.s]) + ", padahal yang diperiksa " + pdN_(H.p[z.s]) + ".", m.c.map(function (c) { return "c" + c.id + "|" + z.s; })); });
  H.nLolos = fpJumlah_(Object.keys(H.lolos), function (s) { return H.lolos[s]; });
  const r = H.n ? H.afkir / H.n : 0;
  H.persen = (r * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + "%"; H.hitung = !H.afkir ? 0 : r <= fpQBatas_() ? 1 : 2; H.putus = m.pts === "" ? H.hitung : Number(m.pts);
  return H;
}
function fpQRinci_(H) { return [H.baik ? pdN_(H.baik) + " sudah dibetulkan" : "", H.tahan ? pdN_(H.tahan) + " ditahan" : "", H.afkir ? pdN_(H.afkir) + " afkir" : ""].filter(Boolean).join(" &#183; ") || "tanpa cacat"; }
function fpQNama_(c) { return c.j === FP_LAIN ? pdT_(c.teks) : c.j; }
function fpQSizeCacat_(m, c, U) { return U.a.map(function (z) { const v = fpAngka_(m, "c" + c.id + "|" + z.s); return v ? pdE_(z.s) + " " + pdN_(v) : ""; }).filter(Boolean).join(" &#183; "); }

/* ---------- menggambar ---------- */

function fpQAtas_(m, H) {
  const x = m.x, o = H.o, a = fpQPilihan_(x), U = H.U, boleh = pdBoleh_("qc");
  if (m.ganti) return fpBlok_("Pilih setoran", fpTaut_("Batal", "fpQGanti"), a.map(function (y) {
    return '<button class="pd-r" data-pd="fpQPilih" data-v="' + pdE_(y.k) + '" type="button"><span class="pd-nm">' + pdE_(pdLine_(y.line) || "Line belum tercatat") + '</span><span class="pd-pc1 pd-num">' + pdN_(y.n) + ' <small>pcs</small></span>' + pdIkon_("kanan") +
      '<span class="pd-kt">' + pdE_([x.warna, y.s ? y.s.idSetoran : "semua setoran"].filter(Boolean).join(", ")) + '</span><span class="pd-s">' + (y.s ? pdTgl_(y.s.tanggal) : "") + '</span></button>';
  }).join(""));
  const ket = o.s ? [pdTgl_(o.s.tanggal) ? "disetor " + pdTgl_(o.s.tanggal) : "", pdT_(o.s.idSetoran)].filter(Boolean).join(", ") : o.line ? "semua setorannya" : "setorannya tidak bernomor";
  let h = '<div class="fp-wr"><div class="fp-stk"><b class="pd-num">' + pdN_(o.n) + '</b><div><b>' + pdE_(pdLine_(o.line || m.line) || "Line belum dipilih") + '</b><small>' + pdE_(ket) + '</small></div>' + (a.length > 1 ? fpTaut_("Ganti", "fpQGanti", "", "setoran") : "") + '</div>';
  if (!H.buka) h += '<div class="fp-uka"><div>' + U.a.map(function (z) { return '<span>' + pdE_(z.s) + ' <b class="pd-num">' + pdN_(z.n) + '</b></span>'; }).join("") + '</div>' + (boleh ? fpTaut_("Periksa sebagian", "fpQSebag") : "") + '</div>';
  else if (boleh) {
    const semua = "Semuanya " + pdN_(o.n) + " pcs.", ptj = m.bebas ? "Isi sesuai barang yang ada. Dicatat atas nama line ini, tanpa nomor setorannya." : U.pas ? "" : U.rinci ? "Sebagian sudah pernah diperiksa, jadi isi per size yang diperiksa sekarang. " + semua : "Rincian size-nya tidak ada di catatan setoran, jadi isi yang diperiksa sekarang. " + semua;
    const taut = m.bebas ? fpTaut_("Ikut catatan setoran", "fpQBebas") : (U.pas ? fpTaut_("Periksa semua", "fpQSebag") : "") + (o.s && U.rinci ? fpTaut_("Size-nya beda dari catatan", "fpQBebas") : "");
    h += '<div class="fp-dlm fp-grs"><span class="pd-lbl">Yang diperiksa sekarang</span>' + fpKisi_("p", U.a, m.isi, "Diperiksa", function (z) { return z.n === null ? "" : (m.bebas ? "tercatat " : U.pas ? "dari " : "maks ") + pdN_(z.n); }) + (ptj ? '<p class="fp-ptj">' + ptj + '</p>' : "") + (taut ? '<div class="fp-tts">' + taut + '</div>' : "") + '</div>';
  }
  return h + '</div>' + (!o.line && boleh ? fpPilihLine_(m) : "");
}
function fpQCacat_(m, U) {
  const jenis = fpQJenis_();
  return m.c.map(function (c, i) {
    const id = c.id, ke = "cacat " + (i + 1), nasib = FP_NASIB.filter(function (n) { return n[0] === c.n; })[0];
    if (id !== m.buka) return '<div class="fp-wr"><div class="fp-brs"><div><b>' + (pdE_(fpQNama_(c)) || "Jenisnya belum dipilih") + '</b><small>' + [fpQSizeCacat_(m, c, U) || "jumlahnya belum diisi", nasib ? nasib[1].toLowerCase() : "keadaannya belum dipilih"].join(", ") + '</small></div>' + fpTaut_("Ubah", "fpQBuka", id, ke) + '</div></div>';
    const pil = jenis.concat(c.j && c.j !== FP_LAIN && jenis.indexOf(c.j) === -1 ? [c.j] : []).map(function (j) { return [j, pdE_(j)]; }).concat([[FP_LAIN, "Lainnya"]]);
    return '<div class="fp-wr" id="fp-q-c' + id + '">' + fpWrh_("Cacat" + (m.c.length > 1 ? " " + (i + 1) : ""), m.c.length > 1 ? fpTaut_("Hapus", "fpQBuang", id, ke) : "") + '<div class="fp-dlm"><div><span class="pd-lbl">Jenisnya</span><div class="fp-chp">' +
      (FP_QC.master ? "" : '<span class="fp-ptj">' + (FP_QC.galat ? "Daftar jenisnya gagal dimuat. " + fpTaut_("Coba lagi", "fpQMaster") : "Memuat daftar jenis...") + '</span>') +
      pil.map(function (p) { return '<button aria-pressed="' + (c.j === p[0]) + '" data-pd="fpQJenis" data-v="' + id + '|' + pdE_(p[0]) + '" type="button">' + p[1] + '</button>'; }).join("") + '</div></div>' +
      (c.j === FP_LAIN ? '<label class="pd-fl"><span>Cacat apa?</span><input autocomplete="off" data-fp-cacat="' + id + '" id="fp-q-l' + id + '" maxlength="60" type="text" value="' + pdE_(c.teks) + '"></label>' : "") +
      '<div><span class="pd-lbl">Berapa pcs, di size mana</span>' + fpKisi_("c" + id, U.a, m.isi, "Cacat") + '</div><div><span class="pd-lbl">Barangnya sekarang</span><div class="pd-seg fp-nsb">' +
      FP_NASIB.map(function (n) { return '<button aria-pressed="' + (c.n === n[0]) + '" data-pd="fpQNasib" data-v="' + id + '|' + n[0] + '" type="button">' + n[1] + '<small>' + n[2] + '</small></button>'; }).join("") + '</div></div></div></div>';
  }).join("") + fpBtn_("+ Cacat lain", "fpQTambah", "", "fp-pn");
}
function fpQCatatan_(m, wajib) {
  if (!m.catBuka) return '<div>' + fpTaut_("Tambah catatan", "fpQCatatan") + '</div>';
  return pdIsian_("fp-q-cat", wajib ? "Alasan keputusannya lebih longgar" : "Catatan", m.cat, "cat", 'type="text" maxlength="300"' + (wajib ? "" : ' placeholder="boleh kosong"')) +
    pdIsian_("fp-q-op", "Operator yang menjahit", m.operator, "operator", 'type="text" maxlength="80" list="fp-q-ops" placeholder="boleh kosong"') + '<datalist id="fp-q-ops">' + ((FP_QC.master && FP_QC.master.daftarOperator) || []).map(function (o) { return '<option value="' + pdE_(o) + '"></option>'; }).join("") + '</datalist>';
}
function fpQPutusan_(H) {
  const batas = (fpQBatas_() * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + "%";
  return fpBlok_("Keputusan", fpTaut_("Ikut hitungan", "fpQPutus", ""), '<div class="fp-dlm"><div class="pd-seg fp-nsb">' + FP_PUTUS.map(function (p, i) {
    return '<button aria-pressed="' + (H.putus === i) + '" data-pd="fpQPutus" data-v="' + i + '" id="fp-q-p' + i + '" type="button">' + p + '</button>';
  }).join("") + '</div><p class="fp-ptj">Hitungannya ' + FP_PUTUS[H.hitung] + ': tanpa afkir berarti Lolos, afkir sampai ' + batas + ' Lolos Bersyarat, lebih dari itu Reject-Rework. Jumlah yang lolos tidak ikut berubah.</p></div>');
}
FP_KARTU.periksa = function (m) {
  const x = m.x, r = pdRupa_(x), boleh = pdBoleh_("qc"), g = { judul: pdE_(r.nama) + (x.warna ? ' <i>' + pdE_(x.warna) + '</i>' : ""), siapa: "Periksa hasil jahit, PO " + fpNoPO_(x.po, r.nama), bd: "pd-form", kls: "fp-atas", tanya: m.jadi || !boleh ? "" : "qc" };
  if (m.jadi) {
    const J = m.jadi, n = fpQBerikut_(m);
    return Object.assign(g, { isi: fpSelesai_(pdN_(J.lolos) + " pcs lolos", fpQRinci_(J).replace(/^./, function (s) { return s.toUpperCase(); }) + ". Keputusan: " + pdE_(J.putus) + "." + (J.tahan ? " Yang ditahan menunggu di daftar pekerjaan." : "")) +
      (J.beda ? '<p class="pd-cttn pd-kotak">Yang tersimpan adalah isian yang pertama dikirim. Perubahan sesudahnya tidak ikut, jadi cocokkan lagi angkanya.</p>' : "") + (J.baru.length ? '<p class="pd-cttn pd-kotak">Jenis cacat baru masuk daftar: ' + pdE_(J.baru.join(", ")) + '.</p>' : ""),
      kaki: n ? fpBtn_("Selesai", "tutup") + fpBtn_(n.teks, "fpPeriksa", n.id, "pd-ut") : fpBtn_("Selesai", "tutup", "", "pd-ut") });
  }
  const H = fpQHitung_(m); let h = m.pulih && !m.sibuk ? '<div class="pd-galat pd-pulih"><span><b>Melanjutkan isian yang tadi.</b> Ini belum tersimpan.</span>' + pdTombol_("Kosongkan", "fpQKosong", "", "pd-kc") + '</div>' : "";
  h += fpQAtas_(m, H);
  if (!boleh) return Object.assign(g, { isi: h + fpLihatSaja_("QC") });
  h += '<div><span class="fp-tnj">Ada yang cacat?</span><p class="fp-pet">Termasuk yang langsung dibetulkan di tempat.</p><div class="pd-seg fp-bsr"><button aria-pressed="' + (m.ada === false) + '" data-pd="fpQAda" data-v="0" type="button">Tidak ada</button><button aria-pressed="' + (m.ada === true) + '" data-pd="fpQAda" data-v="1" type="button">Ada</button></div></div>';
  if (m.ada) h += fpQCacat_(m, H.U);
  if (m.ptsBuka) h += fpQPutusan_(H);
  if (m.ada !== null) h += fpQCatatan_(m, H.putus < H.hitung);
  return Object.assign(g, { isi: h, kakiKls: m.ada === null ? "" : "pd-tot fp-qk", kaki: m.ada === null ? fpBtn_("Simpan", "fpQSimpan", "", "pd-ut", true) : '<div class="fp-pts" id="fp-q-pts"></div><div id="fp-q-tot"></div>' + pdTombolUtama_(m, "Simpan", "fpQSimpan") });
};
/** Dipanggil tiap angka diketik: hanya bilah keputusan, jumlah, dan tanda merah di kotaknya. */
FP_KARTU.periksa.hitung = function (m) {
  const p = document.getElementById("fp-q-pts"), t = document.getElementById("fp-q-tot"); if (!p || !t) return;
  const H = fpQHitung_(m);
  pdTulis_(p, H.salah ? '<span class="pd-mrh">' + pdE_(H.salah) + '</span>' : !H.n ? "" : '<span>Keputusan: ' + FP_PUTUS[H.putus] + (H.afkir ? ", afkir " + H.persen : "") + '</span>' + (m.ptsBuka ? "" : fpTaut_("Ganti", "fpQPutusBuka", "", "keputusan")));
  pdTulis_(t, H.salah ? '<b>Belum pas</b><br>betulkan angkanya' : '<b class="pd-num">' + pdN_(H.nLolos) + ' lolos</b><br>' + (H.n ? fpQRinci_(H) : "belum ada yang diperiksa"));
  fpMerah_(H.merah);
};
/** Daftar segar tiba: batasnya ikut yang baru, isian orang tidak disentuh. Selama jawaban simpan belum pasti, yang dipakai tetap angka saat mengirim. */
FP_KARTU.periksa.segar = function (m, apa) {
  if (m.sibuk || m.jadi || m.gantung) return;
  if (apa === "antrean") {
    const D = pdData_("periksa"), x = fpQBaris_(m.id);
    if (!x) { if (D.jam && !D.jalan && !D.galat && !m.hilang) { m.hilang = true; pdMlPesan_("Setoran ini baru saja selesai diperiksa orang lain, jadi sudah tidak menunggu.", true); } return; }
    if (x !== m.x) {
      const s = JSON.stringify(x.asli), berubah = s !== m.sidik; m.x = x; m.sidik = s; m.hilang = false;
      if (!fpQPilihan_(x).some(function (o) { return o.k === m.k; })) m.k = fpQPilihan_(x)[0].k;
      if (berubah && m.kotor) m.pesan = { t: "Setorannya baru berubah. Periksa lagi line dan angkanya sebelum menyimpan.", galat: true };
    }
  }
  pdMlGambar_(false, true);
};

/* ---------- membuka, mengisi, menyimpan ---------- */

function fpQBaru_(x) {
  return { j: "periksa", id: x.id, x: x, sidik: JSON.stringify(x.asli), k: fpQPilihan_(x)[0].k, line: "", ganti: false, sebag: false, bebas: false, isi: {}, ada: null, c: [], buka: 0, no: 0, catBuka: false, cat: "", operator: "", pts: "", ptsBuka: false, kunci: rjdKunciKirimBaru_(), sibuk: "", gantung: false, jadi: null };
}
function fpPeriksa_(id) {
  const x = fpQBaris_(id), l = FP_DRAF[id];
  if (!x) { pdMlTutup_(); pdKabar_("Setoran ini sudah tidak ada di daftar. Daftarnya dimuat ulang."); pdMuatSumber_("periksa", true); return; }
  fpQMaster_();
  if (l && !l.jadi && (l.sibuk || (l.kotor && l.sidik === JSON.stringify(x.asli)))) { l.x = x; l.pulih = true; l.pesan = null; pdMlBuka_(l); return; }
  pdMlBuka_(FP_DRAF[id] = fpQBaru_(x));
}
/** Yang masih menunggu sesudah ini: warna yang sama dulu, lalu warna lain di order yang sama. */
function fpQBerikut_(m) {
  const x = fpQBaris_(m.id); if (x) return { id: x.id, teks: fpQPilihan_(x)[0].line === m.jadi.line ? "Setoran berikutnya" : "Line berikutnya" };
  const a = pdBarisJ_(pdJ_("periksa")).filter(function (y) { return y.po === m.x.po; }).sort(pdUrut_);
  return a.length ? { id: a[0].id, teks: "Warna berikutnya" } : null;
}
function fpQAktif_() { const m = PD_ML; return m && m.j === "periksa" && !m.sibuk && !m.jadi ? m : null; }
/** Pembungkus aksi yang mengubah kartu. f boleh mengembalikan id kotak yang langsung diisi. lihat = hanya mengganti yang tampak: belum dianggap ada yang diisi. */
function fpQUbah_(f, lihat) { return function (v) { const m = fpQAktif_(); if (!m) return; m.pesan = null; if (!lihat) m.kotor = true; fpGambar_(f(m, v)); }; }
function fpQCacatId_(m, id) { return m.c.filter(function (c) { return c.id === Number(id); })[0]; }
function fpQCacatBaru_(m) { m.no++; m.c.push({ id: m.no, j: "", teks: "", n: "" }); m.buka = m.no; setTimeout(function () { const e = document.getElementById("fp-q-c" + m.no); if (e) e.scrollIntoView({ block: "nearest" }); }, 0); }
/** Kartu cacat yang belum lengkap dibuka, sebabnya disebut -> true kalau ada. Yang kosong sama sekali dibuang, selama bukan satu-satunya. */
function fpQKurang_(m) {
  const U = fpQUkuran_(m, fpQDipilih_(m)), isi = m.c.filter(function (c) { return c.j || c.n || fpQSizeCacat_(m, c, U); });
  if (isi.length) m.c = isi;
  for (let i = 0; i < m.c.length; i++) {
    const c = m.c[i], t = !c.j ? "Pilih jenis cacatnya." : !fpQNama_(c) ? "Tulis dulu cacat apa." : !fpQSizeCacat_(m, c, U) ? "Isi berapa pcs yang cacat." : !c.n ? "Pilih keadaan barangnya sekarang." : "";
    if (t) { m.buka = c.id; m.pesan = { t: t, galat: true }; return true; }
  }
  return false;
}
function fpQSimpan_() {
  const m = fpQAktif_(); if (!m) return;
  const tolak = function (t, id) { m.pesan = { t: t, galat: true }; fpGambar_(id); }, x = m.x, d = x.asli;
  if (!pdBoleh_("qc")) return tolak("Pemeriksaan hasil jahit diisi bagian QC.");
  if (m.ada === null) return tolak("Jawab dulu: ada yang cacat atau tidak.");
  if (m.ada && fpQKurang_(m)) return pdMlGambar_();
  const H = fpQHitung_(m), line = H.o.line || m.line, jenis = {}, lolos = {};
  if (H.salah) return tolak(H.salah);
  if (!H.n) return tolak("Isi dulu berapa yang diperiksa.");
  if (!line) return tolak("Pilih dulu line yang menjahit.");
  if (H.putus < H.hitung && !pdT_(m.cat)) { m.catBuka = true; return tolak("Tulis dulu alasannya, karena keputusannya lebih longgar dari hitungan.", "fp-q-cat"); }
  if (!pdSesi_()) return;
  if (m.ada) m.c.forEach(function (c) {   // jenis yang sama dengan nasib berbeda = satu baris rincian
    const n = fpJumlah_(H.U.a, function (z) { return fpAngka_(m, "c" + c.id + "|" + z.s); }), k = fpQNama_(c).toLowerCase();
    if (jenis[k]) jenis[k].qty += n; else jenis[k] = { jenisCacat: fpQNama_(c), qty: n };
  });
  Object.keys(H.lolos).forEach(function (s) { if (H.lolos[s] > 0) lolos[s] = H.lolos[s]; });
  m.sibuk = "Menyimpan..."; m.ganti = false; pdMlPesan_(""); pdMlGambar_();
  pdKirim_("submitInspeksiQC", { idPermintaan: m.kunci, idPurchaseOrder: x.po, tahap: "Finishing", idLine: line, operator: pdT_(m.operator), brand: d.brand || "", artikel: d.artikel || "", style: d.style || "", warna: d.warna || "",
    idSetoran: H.o.s && !m.bebas ? pdT_(H.o.s.idSetoran) : "", qtyDiperiksa: H.n, qtyLolos: H.nLolos, qtyDiperbaiki: H.baik, qtyDitahan: H.tahan, lolosPerSize: lolos, detailCacat: Object.keys(jenis).map(function (k) { return jenis[k]; }),
    keputusanOverride: H.putus === H.hitung ? "" : FP_PUTUS[H.putus], catatan: pdT_(m.cat) }).then(function (r) {
    if (r.h) return fpQJadi_(m, H, line, r.h);
    fpGagal_(m, r, "Pemeriksaan belum tersimpan");
  });
}
/** Ditolak, atau jawabannya tidak sampai: isiannya tetap di kartu, dan mengirim ulang memakai kunci yang sama. */
function fpGagal_(m, r, judul) { m.sibuk = ""; m.gantung = !!r.putus; if (r.putus) pdMuatSumber_("periksa", true); pdMlGagal_(m, judul, r.putus ? FP_PUTUS_JARING : r.teks); }
function fpQJadi_(m, H, line, h) {
  const q = function (k, v) { return h.duplikat && h[k] !== undefined && h[k] !== null ? Number(h[k]) || 0 : v; };   // kiriman ulang: angka yang tercatat dulu, bukan yang tampak sekarang
  const J = { lolos: q("qtyLolos", H.nLolos), baik: q("qtyDiperbaiki", H.baik), tahan: q("qtyDitahan", H.tahan), afkir: q("qtyAfkir", H.afkir), putus: pdT_(h.keputusan) || FP_PUTUS[H.putus], baru: h.jenisCacatBaru || [], line: line }, M = FP_QC.master, op = pdT_(m.operator);
  J.beda = J.lolos !== H.nLolos || J.baik !== H.baik || J.tahan !== H.tahan || J.afkir !== H.afkir;
  if (M && M.jenisCacatPerTahap) { const a = M.jenisCacatPerTahap.Finishing = M.jenisCacatPerTahap.Finishing || []; J.baru.forEach(function (j) { if (a.indexOf(j) === -1) a.push(j); }); }
  if (M && M.daftarOperator && op && M.daftarOperator.indexOf(op) === -1) M.daftarOperator.push(op);
  delete FP_DRAF[m.id]; if (!J.beda) fpQKurangi_(m, H, line);
  m.jadi = J; m.sibuk = ""; m.pesan = null; m.kotor = false;
  spSesudahTulis_("qc");
  if (PD_ML === m) pdMlGambar_(true); else pdKabar_(pdN_(J.lolos) + " pcs lolos, pemeriksaannya tersimpan.");
  pdSesudah_(PD_TURUNAN.periksa);
}
/** Daftar di layar dikurangi seketika, supaya "berikutnya" tidak menawarkan yang barusan diperiksa. Angka pastinya menyusul dari server. */
function fpQKurangi_(m, H, line) {
  const x = m.x, d = x.asli, s = m.bebas ? null : H.o.s;
  x.pcs -= H.n; d.tersedia = x.pcs; if (d.perLine && d.perLine[line] !== undefined) d.perLine[line] -= H.n;
  if (s) { s.tersedia -= H.n; Object.keys(H.lolos).forEach(function (z) { if (s.perSize && s.perSize[z]) s.perSize[z].sisa -= H.lolos[z]; }); }
  d.setoran = (d.setoran || []).filter(function (y) { return y.tersedia > 0; });
  if (x.pcs <= 0) pdBuang_("periksa", [x.id]);
}

/* ---------- satu order: dari tab Order, tombol Catat, dan subtab QC Finishing ---------- */

function fpPeriksaPO_(po) { const m = { j: "periksaPO", po: po, oto: true, sebab: null, sebabGalat: "", sebabJalan: false }; pdMlBuka_(m); pdMuatSumber_("periksa", false, PD_SEGAR_LAMA_MS); PD_KARTU.periksaPO.segar(m); }
function fpQBarisPO_(po) { return pdData_("periksa").baris.filter(function (x) { return x.po === po; }).sort(pdUrut_); }
function fpQBarisWarna_(j, x) {
  return '<button class="pd-r" data-pd="' + j.buka + '" data-v="' + pdE_(x.id) + '" type="button"><span class="pd-nm">' + pdE_(x.warna || x.nama) + '</span><span class="pd-pc1 pd-num">' + pdN_(x.pcs) + ' <small>pcs</small></span>' + pdIkon_("kanan") + '<span class="pd-kt">' + pdE_([x.nama, x.line].filter(Boolean).join(", ")) + '</span><span class="pd-s">' + pdKapan_(x) + '</span></button>';
}
FP_KARTU.periksaPO = function (m) {
  const D = pdData_("periksa"), a = fpQBarisPO_(m.po), n = pdNamaPO_(pdPO_(m.po), m.po), g = { judul: "Periksa hasil jahit", siapa: pdE_(n.nama) + ' &#183; ' + pdE_(m.po), bd: "pd-rt" }, isi = function (h) { return Object.assign(g, { isi: h }); };
  if (a.length) return isi([pdJ_("periksa"), pdJ_("tahan")].map(function (j) { const b = a.filter(function (x) { return x.kerja === j.k; }); return pdGrup_(j.k === "periksa" ? "Belum diperiksa" : j.n, pdN_(pdJml_(b)) + " pcs", b.map(function (x) { return fpQBarisWarna_(j, x); }).join("")); }).join(""));
  if (!D.jam && D.galat) return isi(pdUlangHtml_(D.galat, "ulang", "periksa"));
  if (m.sebabGalat) return isi(pdUlangHtml_(m.sebabGalat, "fpPeriksaPO", m.po));
  if (!m.sebab) return isi(spMuatHtml_("Memuat setoran..."));
  const jml = function (k) { return fpJumlah_(m.sebab, function (b) { return b[k]; }); };
  return isi(jml("menunggu") > 0 ? pdKosong_("Belum bisa diperiksa", pdN_(jml("menunggu")) + " pcs sudah disetor, tapi belum diterima finishing.", pdBoleh_("konfset") ? pdTombol_("Terima setoran", "terimaPO", m.po, "pd-ut") : "")
    : jml("terkonfirmasi") > 0 ? pdKosong_("Sudah diperiksa semua", pdN_(jml("sudahDiperiksa")) + " pcs dari order ini sudah lewat QC.") : pdKosong_("Belum ada setoran", "Line belum menyetor hasil jahit order ini ke finishing."));
};
FP_KARTU.periksaPO.segar = function (m) {
  const D = pdData_("periksa"), a = fpQBarisPO_(m.po);
  if (a.length === 1 && m.oto && !D.jalan) { m.oto = false; PD_AKSI[pdJ_(a[0].kerja).buka](a[0].id); return; }   // tidak ada yang perlu dipilih
  if (!a.length && D.jam && !D.jalan && !m.sebab && !m.sebabJalan && !m.sebabGalat) {
    m.sebabJalan = true;
    pdBaca_("getTersediaQC", { idPurchaseOrder: m.po }).then(function (d) { m.sebab = d.baris || []; }, function (e) { m.sebabGalat = spPesanGalat_(e, "Setoran order ini"); }).then(function () { m.sebabJalan = false; if (PD_ML === m) pdMlGambar_(); });
  }
  pdMlGambar_(false, true);
};

/* ---------- barang cacat yang masih dibetulkan ---------- */

/** Size yang mungkin ditahan = yang setorannya belum semua lolos. Jumlahnya kurang dari yang ditahan = catatan lamanya tidak lengkap, jadi tidak dibatasi. */
function fpTUkuran_(x) {
  const q = x.asli.perSize || {}, a = fpUkuranUrut_(Object.keys(q)).map(function (s) { return { s: s, n: Math.min(Number(q[s]) || 0, x.pcs) }; }).filter(function (z) { return z.n > 0; }), n = fpJumlah_(a, function (z) { return z.n; }), umum = x.asli.ukuran || [];
  if (n >= x.pcs) return { a: a, pas: n === x.pcs };
  return { a: fpUkuranUrut_(umum.length ? umum : (FP_QC.master && FP_QC.master.sizeKolom) || LP_SIZE_ORDER_DIKENAL).map(function (s) { return { s: s, n: null }; }), pas: false };
}
function fpTHitung_(m) {
  const U = fpTUkuran_(m.x), H = { U: U, per: {}, lolos: 0, afkir: fpAngka_(m, "afkir"), salah: "", merah: [] };
  U.a.forEach(function (z) { const v = fpAngka_(m, "t|" + z.s); if (v) H.per[z.s] = v; H.lolos += v; if (z.n !== null && v > z.n && !H.salah) { H.salah = "Size " + z.s + " paling banyak " + pdN_(z.n) + "."; H.merah = ["t|" + z.s]; } });
  H.n = H.lolos + H.afkir;
  if (H.n > m.x.pcs && !H.salah) { H.salah = "Jumlahnya " + pdN_(H.n) + " pcs, padahal yang masih dibetulkan " + pdN_(m.x.pcs) + "."; H.merah = U.a.map(function (z) { return "t|" + z.s; }).concat("afkir"); }
  return H;
}
FP_KARTU.tahan = function (m) {
  const x = m.x, r = pdRupa_(x), J = m.jadi, boleh = pdBoleh_("qc"), g = { judul: pdE_(r.nama) + (x.warna ? ' <i>' + pdE_(x.warna) + '</i>' : ""), siapa: "Cacat yang masih dibetulkan, PO " + fpNoPO_(x.po, r.nama), bd: "pd-form", kls: "fp-atas" };
  if (J) return Object.assign(g, { isi: fpSelesai_([J.lolos ? pdN_(J.lolos) + " pcs lolos" : "", J.afkir ? pdN_(J.afkir) + " pcs afkir" : ""].filter(Boolean).join(", "), J.sisa > 0 ? "Sisa " + pdN_(J.sisa) + " pcs masih dibetulkan." : "Tidak ada lagi yang masih dibetulkan."), kaki: fpBtn_("Selesai", "tutup", "", "pd-ut") });
  const h = '<div class="fp-wr"><div class="fp-stk"><b class="pd-num">' + pdN_(x.pcs) + '</b><div><b>' + pdE_(x.line || pdLine_(m.line) || "Line belum dipilih") + '</b><small>' + (pdTgl_(x.tgl) ? "ditahan sejak " + pdTgl_(x.tgl) : "ditahan") + '</small></div></div></div>', U = fpTUkuran_(x);
  if (!boleh) return Object.assign(g, { isi: h + fpLihatSaja_("QC") });
  return Object.assign(g, { isi: h + (x.idLine ? "" : fpPilihLine_(m)) + fpBlok_("Yang sudah beres dan lolos", U.pas ? fpTaut_("Semua lolos", "fpTSemua") : "", '<div class="fp-dlm">' + fpKisi_("t", U.a, m.isi, "Lolos", function (z) { return z.n === null ? "" : "maks " + pdN_(z.n); }) + '</div>') +
    '<label class="fp-wr fp-agk"><b>Yang akhirnya afkir</b><input autocomplete="off" data-pd-qty="afkir" id="fp-t-afkir" inputmode="numeric" maxlength="5" placeholder="0" type="text" value="' + pdE_(m.isi.afkir) + '"></label>' + fpQCatatan_(m, false),
    kakiKls: "pd-tot fp-qk", kaki: '<div class="fp-pts" id="fp-t-pts"></div><div id="fp-t-tot"></div>' + pdTombolUtama_(m, "Simpan", "fpTSimpan") });
};
FP_KARTU.tahan.hitung = function (m) {
  const p = document.getElementById("fp-t-pts"), t = document.getElementById("fp-t-tot"), H = fpTHitung_(m); if (!p || !t) return;
  pdTulis_(p, H.salah ? '<span class="pd-mrh">' + pdE_(H.salah) + '</span>' : "");
  pdTulis_(t, H.salah ? '<b>Belum pas</b><br>betulkan angkanya' : '<b class="pd-num">' + pdN_(H.n) + ' pcs</b><br>' + (H.n < m.x.pcs ? "sisa " + pdN_(m.x.pcs - H.n) + " masih dibetulkan" : "tidak ada sisa"));
  fpMerah_(H.merah);
};
FP_KARTU.tahan.segar = function (m, apa) {
  if (m.sibuk || m.jadi || m.gantung) return;
  if (apa === "antrean") {
    const x = fpQBaris_(m.x.id), D = pdData_("periksa");
    if (!x) { if (D.jam && !D.jalan && !D.galat && !m.hilang) { m.hilang = true; pdMlPesan_("Yang ini baru saja diselesaikan orang lain.", true); } return; }
    m.x = x;
  }
  pdMlGambar_(false, true);
};
function fpTahan_(id) {
  const x = fpQBaris_(id); if (!x) { pdMlTutup_(); pdKabar_("Yang ini sudah tidak ada di daftar. Daftarnya dimuat ulang."); pdMuatSumber_("periksa", true); return; }
  fpQMaster_(); pdMlBuka_({ j: "tahan", x: x, line: "", isi: {}, catBuka: false, cat: "", operator: "", kunci: rjdKunciKirimBaru_(), sibuk: "", gantung: false, jadi: null });
}
function fpTSimpan_() {
  const m = PD_ML; if (!m || m.j !== "tahan" || m.sibuk || m.jadi) return;
  const H = fpTHitung_(m), x = m.x, d = x.asli, line = x.idLine || m.line;
  if (!pdBoleh_("qc")) return pdMlPesan_("Pemeriksaan hasil jahit diisi bagian QC.", true);
  if (H.salah) return pdMlPesan_(H.salah, true);
  if (!H.n) return pdMlPesan_("Isi dulu berapa yang lolos atau afkir.", true);
  if (!line) return pdMlPesan_("Pilih dulu line yang menjahit.", true);
  if (!pdSesi_()) return;
  m.sibuk = "Menyimpan..."; pdMlPesan_(""); pdMlGambar_();
  pdKirim_("submitInspeksiQC", { jenisSesi: "penyelesaian", idPermintaan: m.kunci, idPurchaseOrder: x.po, tahap: "Finishing", idLine: line, operator: pdT_(m.operator), brand: d.brand || "", artikel: d.artikel || "", style: d.style || "", warna: d.warna || "", idSetoran: pdT_(d.idSetoran), qtyLolos: H.lolos, qtyAfkir: H.afkir, lolosPerSize: H.per, catatan: pdT_(m.cat) }).then(function (r) {
    if (!r.h) return fpGagal_(m, r, "Belum tersimpan");
    const dup = r.h.duplikat, J = m.jadi = { lolos: dup ? Number(r.h.qtyLolos) || 0 : H.lolos, afkir: dup ? Number(r.h.qtyAfkir) || 0 : H.afkir }; J.sisa = x.pcs - J.lolos - J.afkir; m.sibuk = ""; m.pesan = null; m.kotor = false;
    if (J.sisa > 0) x.pcs = J.sisa; else pdBuang_("periksa", [x.id]);
    spSesudahTulis_("qc"); if (PD_ML === m) pdMlGambar_(true); else pdKabar_(pdN_(J.lolos + J.afkir) + " pcs yang dibetulkan sudah dicatat."); pdSesudah_(PD_TURUNAN.periksa);
  });
}

Object.assign(FP_AKSI, {
  fpPeriksa: fpPeriksa_, fpPeriksaPO: fpPeriksaPO_, fpTahan: fpTahan_, fpTSimpan: fpTSimpan_, fpQSimpan: fpQSimpan_,
  fpQMaster: function () { fpQMaster_(); pdMlGambar_(); },
  fpQGanti: fpQUbah_(function (m) { m.ganti = !m.ganti; }, true),
  fpQPilih: fpQUbah_(function (m, k) { if (k !== m.k) { m.k = k; m.sebag = false; m.bebas = false; Object.keys(m.isi).forEach(function (i) { if (i.indexOf("p|") === 0) delete m.isi[i]; }); } m.ganti = false; }, true),
  fpQLine: function (v) { const m = PD_ML; if (!m || m.sibuk || m.jadi) return; m.line = v; m.pesan = null; m.kotor = true; pdMlGambar_(); },
  fpQSebag: fpQUbah_(function (m) { m.sebag = !m.sebag; return m.sebag ? "fp-k-p-0" : ""; }, true),
  fpQBebas: fpQUbah_(function (m) { m.bebas = !m.bebas; if (m.bebas) m.sebag = true; }, true),
  fpQAda: fpQUbah_(function (m, v) { m.ada = v === "1"; if (m.ada && !m.c.length) fpQCacatBaru_(m); }),
  fpQJenis: fpQUbah_(function (m, v) { const i = v.indexOf("|"), c = fpQCacatId_(m, v.slice(0, i)); if (!c) return ""; c.j = v.slice(i + 1); return c.j === FP_LAIN ? "fp-q-l" + c.id : ""; }),
  fpQNasib: fpQUbah_(function (m, v) { const a = v.split("|"), c = fpQCacatId_(m, a[0]); if (c) c.n = a[1]; }),
  fpQTambah: fpQUbah_(function (m) { if (!fpQKurang_(m)) fpQCacatBaru_(m); }),
  fpQBuka: fpQUbah_(function (m, id) { if (!fpQKurang_(m) && fpQCacatId_(m, id)) m.buka = Number(id); }),
  fpQBuang: fpQUbah_(function (m, id) { m.c = m.c.filter(function (c) { return c.id !== Number(id); }); Object.keys(m.isi).forEach(function (k) { if (k.indexOf("c" + id + "|") === 0) delete m.isi[k]; }); m.buka = m.c.length ? m.c[m.c.length - 1].id : 0; if (!m.c.length) m.ada = null; }),
  fpQCatatan: function () { const m = PD_ML; if (!m || m.sibuk) return; m.catBuka = true; fpGambar_("fp-q-cat"); },
  /* "Ganti" ada di kaki kartu, pilihannya di badan kartu: di HP itu di luar layar, jadi digulirkan sampai seluruh bloknya tampak. */
  fpQPutusBuka: fpQUbah_(function (m) { m.ptsBuka = true; setTimeout(function () { const e = document.getElementById("fp-q-p0"); if (e) e.closest(".fp-wr").scrollIntoView({ block: "nearest" }); }, 0); return "fp-q-p" + fpQHitung_(m).putus; }, true),
  fpQPutus: fpQUbah_(function (m, v) { m.pts = v; m.ptsBuka = v !== ""; if (v !== "" && Number(v) < fpQHitung_(m).hitung) m.catBuka = true; }),
  fpQKosong: function () { const m = PD_ML; if (m && m.j === "periksa" && !m.sibuk) pdMlBuka_(FP_DRAF[m.id] = fpQBaru_(m.x)); },
  fpTSemua: function () { const m = PD_ML; if (!m || m.j !== "tahan" || m.sibuk) return; fpTUkuran_(m.x).a.forEach(function (z) { m.isi["t|" + z.s] = String(z.n); }); m.kotor = true; m.pesan = null; pdMlGambar_(); }
});
document.addEventListener("input", function (ev) {
  const t = ev.target, id = t && t.getAttribute ? t.getAttribute("data-fp-cacat") : null, m = id && fpQAktif_(), c = m && fpQCacatId_(m, id);
  if (c) { c.teks = t.value; m.kotor = true; if (m.pesan) pdMlPesan_(""); }
});

/* ============================================================
 * 3. PACKING
 * ============================================================
 * Satu order, tiga langkah: Plastik (jumlah per warna dan size diisi sekaligus), Karung (dibagi sendiri, tinggal ditimbang), Tutup (cocokkan, cetak,
 * tutup). Dulu satu warna dan size = satu kali simpan. Rutenya: buatPacking, buatPlastikBanyak (gs @521), isiKarungMassal, tutupPacking.
 *
 * Batas isi, kombinasi set, dan pembagian karung memakai pembantu form lamanya (spKmsSiap_, spKmsSetKombinasi_, spKmsMkSusun_) lewat fpKmsPinjam_,
 * supaya kartu dan subtab lama tidak pernah berselisih hitungan. Subtab Packing yang lama tetap utuh di bawah daftarnya: koreksi, packing susulan
 * baru, surat jalan, dan penerimaan dikerjakan di sana.
 *
 * Keadaan kartu (m): po, mau (dibuka dari "siap" atau "draf"), l (langkah), d (getPackingSiap), dt (getDetailPacking packing yang belum ditutup, null =
 * belum dibuat), isi ("k0|S" = pcs, "s0.1|S" = set, "isipl" = isi per plastik, "per" = plastik per karung), kg (berat per karung; kuncinya memuat
 * jumlah plastiknya, jadi isi karung berubah = kotaknya kosong lagi), set (mengisi per set), bungkus, status, packer, pemeriksa, periksa, ubah ("Cara
 * mengisi" terbuka), kunci (idPermintaan per rute, baru diganti sesudah rutenya berhasil), gantung (jawaban simpan tidak sampai), tanya (set yang
 * terbelah, menunggu keputusan), jalan, tunggu, galat, sibuk, jadi. */

const FP_KMS = { packer: "", pemeriksa: "", basi: false, lama: false };   // dua nama terakhir, selama halaman terbuka; basi = daftar pekerjaan dibaca ulang begitu kartunya ditutup; lama = ditutup untuk pindah ke form lama, yang memuat datanya sendiri
const FP_KMS_KE = ["pertama", "kedua", "ketiga", "keempat", "kelima", "keenam", "ketujuh", "kedelapan", "kesembilan", "kesepuluh"];
const FP_KMS_MAKS = { isi: 200, kg: 200, karung: 60, baris: 300, plastik: 3000 };   // sama dengan batas di server: packing.js, karung-massal.js, plastik-massal.js

/** Menjalankan pembantu form Packing lama memakai data kartu ini. per = plastik per karung, hanya untuk rencana karung. */
function fpKmsPinjam_(m, f, per) {
  const lama = { data: SP_KMS.data, detail: SP_KMS.detail, mk: SP_KMS.mk };
  SP_KMS.data = m.d; SP_KMS.detail = m.dt; SP_KMS.mk = { isi: per || 1, berat: "", ubah: {} };
  try { return f(); } finally { Object.assign(SP_KMS, lama); }
}
function fpKmsUnit_(m) { return m.dt ? rjdKmsUnitPlastik_(m.dt.plastik || []).filter(function (x) { return x.status === "Aktif"; }) : []; }   // satu plastik berisi satu set tetap satu
function fpKmsPcs_(a) { return fpJumlah_(a, function (x) { return x.gabung ? x.pcs : x.qty; }); }
function fpKmsKarung_(m, status) { return ((m.dt && m.dt.karung) || []).filter(function (k) { return k.status === status; }).sort(function (a, b) { return a.no - b.no; }); }
function fpKmsKode_(no) { return "K" + String(no).padStart(2, "0"); }
function fpKmsKe_(pk) { return FP_KMS_KE[pk.kirimanKe - 1] || "ke-" + pdE_(pk.kirimanKe); }
/** Sampai di mana packing ini -> { ada: jumlah plastiknya, karung: semuanya sudah di karung yang tertutup }. */
function fpKmsSampai_(m) { const a = fpKmsUnit_(m); return { ada: a.length, karung: a.length > 0 && a.every(function (x) { return x.idKarung; }) && !fpKmsKarung_(m, "Terbuka").length }; }
function fpKmsItem_(m, id) { return (m.d.item || []).filter(function (o) { return o.idDetailOrder === id; })[0]; }
function fpKmsSiap_(m, id) { return fpKmsPinjam_(m, function () { return Number(spKmsSiap_(fpKmsItem_(m, id))) || 0; }); }   // packing susulan: sisa isi surat jalannya
function fpKmsSiapPcs_(m) { return fpJumlah_(m.d.item || [], function (o) { return o.idDetailOrder ? Math.max(0, fpKmsSiap_(m, o.idDetailOrder)) : 0; }); }
function fpKmsBanyak_(m) { return pdUnik_((m.d.item || []).map(function (o) { return [o.artikel, o.style].map(pdT_).join("|"); })).length > 1; }   // lebih dari satu barang: warnanya saja tidak cukup
function fpKmsSebut_(m, o) { return [fpKmsBanyak_(m) ? pdT_(o.style) || pdT_(o.artikel) : "", pdT_(o.warna), pdT_(o.size)].filter(Boolean).join(" "); }
/** "P001 sampai P008, P012": nomor yang berurutan digabung. */
function fpKmsNomor_(a) {
  const r = []; a.map(function (x) { return x.no; }).sort(function (x, y) { return x - y; }).forEach(function (n) { const x = r[r.length - 1]; if (x && n === x[1] + 1) x[1] = n; else r.push([n, n]); });
  return r.map(function (x) { return spKmsNo_(x[0]) + (x[1] > x[0] ? " sampai " + spKmsNo_(x[1]) : ""); }).join(", ");
}

/** Yang bisa diisi, satu kelompok per warna -> [{ k, nama, gaya, set, a: [{ s, n, item }] }]. n = batasnya: pcs, atau jumlah set yang lengkap. */
function fpKmsGrup_(m) {
  const banyak = fpKmsBanyak_(m), per = {}, hasil = []; let no = 0;
  const masuk = function (kunci, awal, isi, z) { let g = per[kunci]; if (!g) { g = per[kunci] = Object.assign({ k: awal, a: [] }, isi); hasil.push(g); } g.a.push(z); };
  fpKmsPinjam_(m, function () {
    (m.d.set || []).forEach(function (s, i) {
      const satu = spKmsSetSatuWarna_(s), w = [];
      spKmsSetKombinasi_(s).forEach(function (c) {
        const warna = satu ? "" : pdT_(c.item[0].warna); if (w.indexOf(warna) === -1) w.push(warna);
        masuk("s" + i + "|" + warna, "s" + i + "." + w.indexOf(warna), { set: s, nama: warna || pdT_(s.nama), gaya: warna ? pdT_(s.nama) : "" }, { s: pdT_(c.item[0].size), n: c.siapSet, item: c.item });
      });
    });
    (m.d.item || []).forEach(function (o) {
      if (!o.idDetailOrder) return;
      const kunci = "k|" + [o.artikel, o.style, o.warna].map(pdT_).join("|").toLowerCase(), baru = !per[kunci];
      masuk(kunci, "k" + no, { set: null, nama: pdT_(o.warna) || pdT_(o.style), gaya: banyak ? pdT_(o.style) || pdT_(o.artikel) : "" }, { s: pdT_(o.size), n: Number(spKmsSiap_(o)) || 0, item: [o] });
      if (baru) no++;
    });
  });
  hasil.forEach(function (g) { const u = fpUkuranUrut_(g.a.map(function (z) { return z.s; })); g.a.sort(function (x, y) { return u.indexOf(x.s) - u.indexOf(y.s); }); });
  return hasil;
}
/** Yang tampak di cara mengisi yang sedang dipilih: size yang masih siap, atau yang sudah terlanjur diisi. */
function fpKmsTampil_(m, G) {
  return G.filter(function (g) { return !!g.set === !!m.set; }).map(function (g) { return Object.assign({}, g, { a: g.a.filter(function (z) { return z.n > 0 || fpAngka_(m, g.k + "|" + z.s) > 0; }) }); }).filter(function (g) { return g.a.length; });
}
function fpKmsIsiBiasa_(m) { return Number(m.dt && m.dt.packing.isiStandar) || Number((m.d.konstanta || {}).isiDefault) || 12; }
/** Semua angka langkah Plastik. Batasnya per barang, atas isian per set dan satuan sekaligus: barang yang sama boleh terpakai di keduanya. */
function fpKmsHitung_(m) {
  const pk = m.dt && m.dt.packing, tulis = pdT_(m.isi.isipl), isi = parseInt(tulis, 10) || fpKmsIsiBiasa_(m), G = fpKmsGrup_(m);
  const H = { G: G, isi: isi, baris: [], plastik: 0, pcs: 0, set: 0, satuan: 0, n: {}, siap: {}, pakai: {}, salah: "", merah: [] };
  const salah = function (t, k) { if (!H.salah) H.salah = t; H.merah = H.merah.concat(k); };
  if (tulis !== "" && !(parseInt(tulis, 10) > 0)) salah("Isi per plastik paling sedikit 1.", ["isipl"]);
  else if (isi > (pk ? fpKmsIsiBiasa_(m) : FP_KMS_MAKS.isi)) salah("Isi per plastik paling banyak " + (pk ? fpKmsIsiBiasa_(m) + ", sesuai isi standar packing ini." : FP_KMS_MAKS.isi + "."), ["isipl"]);
  G.forEach(function (g) {
    H.n[g.k] = 0; H.siap[g.k] = fpJumlah_(g.a, function (z) { return Math.max(0, z.n); });
    g.a.forEach(function (z) {
      const k = g.k + "|" + z.s, v = fpAngka_(m, k), n = z.item.length, id = z.item.map(function (o) { return o.idDetailOrder; }); if (!v) return;
      H.n[g.k] += v; H[g.set ? "set" : "satuan"] += v; H.pcs += v * n; H.plastik += Math.ceil(v / isi) * (g.set && m.bungkus !== "gabung" ? n : 1);
      id.forEach(function (i) { const p = H.pakai[i] = H.pakai[i] || { n: 0, k: [] }; p.n += v; p.k.push(k); });
      H.baris.push(g.set ? { idSetPO: g.set.id, jumlahSet: v, anggota: id, bungkus: m.bungkus } : { idDetailOrder: id[0], totalPcs: v });
    });
  });
  const kata = m.dt && m.dt.susulan ? "sisa di surat jalan " : "siap ";
  Object.keys(H.pakai).forEach(function (i) {
    const p = H.pakai[i], s = Math.max(0, fpKmsSiap_(m, i)); if (p.n <= s) return;
    salah(fpKmsSebut_(m, fpKmsItem_(m, i)) + ": " + kata + pdN_(s) + (p.k.length > 1 ? ", terpakai " + pdN_(p.n) + " di isian per set dan satuan." : ", diisi " + pdN_(p.n) + "."), p.k);
  });
  return H;
}
/** Pembagian karung -> { baris, bebas }; tiap baris ditambah k = kunci kotak beratnya. Aturannya milik form lama (spKmsMkSusun_). */
function fpKmsRencana_(m) {
  const per = parseInt(m.isi.per, 10) || spKmsMkBawaan_(m.dt).isi, R = fpKmsPinjam_(m, function () { return spKmsMkSusun_(m.dt); }, per);
  R.baris.forEach(function (b) { b.k = b.kunci + "#" + b.plastik; }); return R;
}
/** Kotak berat -> kg; 0 = belum diisi, NaN = tidak terbaca atau di luar batas. "20," = angkanya masih diketik. */
function fpKmsKg_(t) { const n = spParseDesimal_(pdT_(t).replace(/[.,]$/, "")); return n > FP_KMS_MAKS.kg ? NaN : n; }
/** Isi beberapa plastik -> [{ nama, gaya, q: { size: pcs }, n }], satu per warna. Plastik berisi satu set dihitung per anggotanya. */
function fpKmsPerWarna_(m, unit) {
  const per = {}, hasil = [], banyak = fpKmsBanyak_(m);
  unit.forEach(function (u) { (u.gabung ? u.anggota : [u]).forEach(function (x) {
    const k = [x.artikel, x.style, x.warna].map(pdT_).join("|").toLowerCase(), s = pdT_(x.size), n = Number(x.qty) || 0;
    if (!per[k]) { per[k] = { nama: pdT_(x.warna) || pdT_(x.style), gaya: banyak ? pdT_(x.style) || pdT_(x.artikel) : "", q: {}, n: 0 }; hasil.push(per[k]); }
    per[k].q[s] = (per[k].q[s] || 0) + n; per[k].n += n;
  }); });
  return hasil;
}
function fpKmsSizeTeks_(q) { return fpUkuranUrut_(Object.keys(q)).map(function (s) { return pdE_(s) + " " + pdN_(q[s]); }).join(" &#183; "); }
function fpKmsTerisi_(m) { return Object.keys(m.isi).some(function (k) { return k.indexOf("|") > 0 && fpAngka_(m, k) > 0; }); }

/* ---------- menggambar ---------- */

function fpKmsAtas_(m) {
  const s = fpKmsSampai_(m), kini = m.l || "plastik", bisa = { plastik: true, karung: s.ada > 0, tutup: s.karung }, su = { plastik: s.ada > 0, karung: s.karung };
  return '<div aria-label="Langkah packing" class="fp-lkh" role="group">' + [["plastik", "Plastik"], ["karung", "Karung"], ["tutup", "Tutup"]].map(function (x) {
    const ini = x[0] === kini;
    return '<button' + (ini ? ' aria-current="step"' : "") + (su[x[0]] && !ini ? ' class="fp-su"' : "") + ' data-pd="fpKmsTab" data-v="' + x[0] + '" type="button"' + (ini || (bisa[x[0]] && !m.jalan) ? "" : " disabled") + '>' + (su[x[0]] && !ini ? pdIkon_("centang", 15, 2.6) : "") + x[1] + '</button>';
  }).join("") + '</div>';
}
function fpKmsPulih_(ada) { return ada ? '<div class="pd-galat pd-pulih"><span><b>Melanjutkan isian yang tadi.</b> Ini belum tersimpan.</span>' + pdTombol_("Kosongkan", "fpKmsKosong", "", "pd-kc") + '</div>' : ""; }
function fpKmsSemuaPacking_() { return '<div>' + fpTaut_("Lihat semua packing order ini", "fpKmsLama") + '</div>'; }
function fpKmsNamaGrup_(g) { return pdE_(g.nama) + (g.gaya ? ' <i>' + pdE_(g.gaya) + '</i>' : ""); }
function fpKmsJml_(H, g) { return pdN_(H.n[g.k]) + " dari " + pdN_(H.siap[g.k]); }
/** Laptop: satu tabel warna kali size. Size-nya lebih dari tujuh = kotaknya terlalu sempit, jadi berjajar per warna seperti di HP. */
function fpKmsTabel_(m, H, G, kata) {
  const u = fpUkuranUrut_(pdUnik_([].concat.apply([], G.map(function (g) { return g.a.map(function (z) { return z.s; }); })))); if (!pdLebar_() || u.length > 7) return "";
  return '<div class="fp-wr"><table class="fp-tks fp-ktk"><thead><tr><th>' + (m.set ? "Set" : "Warna") + '</th>' + u.map(function (s) { return '<th>' + pdE_(s) + '</th>'; }).join("") + '<th>Jumlah</th><th><span class="pd-sr">Isi semua</span></th></tr></thead><tbody>' + G.map(function (g) {
    return '<tr><td><b>' + fpKmsNamaGrup_(g) + '</b></td>' + u.map(function (s) {
      const i = g.a.map(function (z) { return z.s; }).indexOf(s), k = g.k + "|" + s; if (i < 0) return '<td class="fp-nol">&#183;</td>';
      return '<td><input aria-label="' + pdE_(g.nama + " size " + s) + '" autocomplete="off" data-pd-qty="' + pdE_(k) + '" enterkeyhint="next" id="fp-k-' + pdE_(g.k) + '-' + i + '" inputmode="numeric" maxlength="5" placeholder="0" type="text" value="' + pdE_(m.isi[k]) + '"><small>' + kata + pdN_(g.a[i].n) + '</small></td>';
    }).join("") + '<td class="pd-num" id="fp-kms-n-' + pdE_(g.k) + '">' + fpKmsJml_(H, g) + '</td><td>' + fpTaut_("Semua", "fpKmsSemua", g.k, g.nama) + '</td></tr>';
  }).join("") + '</tbody></table></div>';
}
function fpKmsCara_(m, H) {
  const gabung = m.set && m.bungkus === "gabung", nama = pdUnik_([].concat.apply([], fpKmsUnit_(m).map(function (x) { return [pdT_(x.packer), pdT_(x.pemeriksa)]; })));
  const orang = '<div class="fp-dua">' + pdIsian_("fp-kms-packer", "Packer", m.packer, "packer", 'type="text" maxlength="60" list="fp-kms-nama"') + pdIsian_("fp-kms-pemeriksa", "Pemeriksa", m.pemeriksa, "pemeriksa", 'type="text" maxlength="60" list="fp-kms-nama" placeholder="boleh kosong"') + '</div>' +
    '<datalist id="fp-kms-nama">' + nama.map(function (n) { return '<option value="' + pdE_(n) + '"></option>'; }).join("") + '</datalist>';
  if (!m.ubah) return '<div class="fp-wr"><div class="fp-brs"><div>Isi <b class="pd-num">' + pdN_(H.isi) + '</b>' + (gabung ? " set" : "") + ' per plastik, barang ' + pdE_(m.status.toLowerCase()) + (m.set ? ", set " + (gabung ? "digabung" : "terpisah") : "") +
    (m.tanyaNama ? "" : '<small>Packer ' + pdE_(m.packer) + (pdT_(m.pemeriksa) ? ", pemeriksa " + pdE_(m.pemeriksa) : "") + '</small>') + '</div>' + fpTaut_("Ubah", "fpKmsCara", "1", "cara mengisi") + '</div>' + (m.tanyaNama ? '<div class="fp-dlm fp-grs">' + orang + '</div>' : "") + '</div>';
  const pil = function (aksi, a, kini) { return '<div class="pd-seg">' + a.map(function (x) { return '<button aria-pressed="' + (x[0] === kini) + '" data-pd="' + aksi + '" data-v="' + pdE_(x[0]) + '" type="button">' + pdE_(x[1]) + (x[2] ? '<small>' + x[2] + '</small>' : "") + '</button>'; }).join("") + '</div>'; };
  return fpBlok_("Cara mengisi", fpTaut_("Selesai", "fpKmsCara", "0"), '<div class="fp-dlm"><label class="fp-agk fp-pls"><b>' + (gabung ? "Set per plastik" : "Isi per plastik") + '</b><input autocomplete="off" data-pd-qty="isipl" id="fp-kms-isi" inputmode="numeric" maxlength="3" placeholder="' + fpKmsIsiBiasa_(m) + '" type="text" value="' + pdE_(m.isi.isipl) + '"></label>' +
    '<div><span class="pd-lbl">Status barang</span>' + pil("fpKmsStatus", ((m.d.konstanta || {}).statusBarang || ["Normal", "Noda", "Tanpa Label"]).map(function (s) { return [s, s]; }), m.status) + '</div>' +
    ((m.d.set || []).length ? '<div><span class="pd-lbl">Bungkus set</span>' + pil("fpKmsBungkus", [["terpisah", "Terpisah", "plastik per barang"], ["gabung", "Digabung", "plastik per set"]], m.bungkus) + '</div>' : "") + orang + '</div>');
}
/** Plastik yang sudah tersimpan di packing ini. Yang karungnya sudah ditutup tidak bisa dibatalkan dari sini: buka karungnya dulu. */
function fpKmsJadiHtml_(m) {
  const a = fpKmsUnit_(m), luar = a.filter(function (x) { return !x.idKarung; }).length, kr = {}; if (!a.length) return "";
  const kepala = '<div class="fp-brs"><div><b>' + pdN_(a.length) + ' plastik sudah jadi</b><small>' + pdN_(fpKmsPcs_(a)) + ' pcs, ' + (luar ? pdN_(luar) + " belum masuk karung" : "semua di dalam karung") + '</small></div>' + fpTaut_(m.lihat ? "Sembunyikan" : "Lihat", "fpKmsLihat", "", "plastik yang sudah jadi") + '</div>';
  if (!m.lihat) return '<div class="fp-wr">' + kepala + '</div>';
  (m.dt.karung || []).forEach(function (k) { kr[k.idKarung] = k; });
  return '<div class="fp-wr">' + kepala + spKmsRentang_(m.dt.plastik || []).map(function (r) {
    const u = a.filter(function (x) { return r.ids.indexOf(x.idPlastik) !== -1; }), k = kr[r.idKarung], nomor = fpKmsNomor_(u), n = r.ids.length;
    if (m.batal === r.ids[0]) return '<div id="fp-kms-btl" tabindex="-1"><div class="fp-brs"><div><b>Batalkan ' + nomor + '?</b><small>' + pdN_(r.pcs) + ' pcs kembali siap dipacking. Labelnya sudah dicetak? Buang, karena nomornya bisa dipakai lagi.</small></div></div><div class="fp-dlm2">' + fpBtn_("Tidak jadi", "fpKmsBatal", "", "", !!m.sibuk) + fpBtn_("Ya, batalkan", "fpKmsYaBatal", "", "fp-mr", !!m.sibuk) + '</div></div>';
    return '<div class="fp-brs"><div><b>' + nomor + '</b><small>' + pdE_(r.gabung ? fpKmsPinjam_(m, function () { return spKmsNamaSet_(r.idSetPO); }) + " " + r.label.replace(/ · /g, " ") : fpKmsSebut_(m, u[0])) + ', ' + (n > 1 ? "masing-masing " : "") + pdN_(r.qty) + (r.gabung ? " set" : " pcs") +
      (r.statusBarang && r.statusBarang !== "Normal" ? ", " + pdE_(r.statusBarang.toLowerCase()) : "") + (k ? ", " + fpKmsKode_(k.no) + (k.status === "Tertutup" ? " sudah ditutup" : "") : "") + '</small></div>' + (k && k.status === "Tertutup" ? "" : fpTaut_("Batalkan", "fpKmsBatal", r.ids[0], nomor)) + '</div>';
  }).join("") + '</div>';
}
function fpKmsKartuPlastik_(m) {
  const H = fpKmsHitung_(m), G = fpKmsTampil_(m, H.G), S = m.dt && m.dt.susulan, siap = fpKmsSiapPcs_(m), ada = fpKmsSampai_(m), kata = S ? "sisa " : "siap ", luar = m.d.diLuarOrder || [], t = m.d.total || {};
  const catatan = (luar.length ? '<p class="pd-cttn pd-kotak">' + pdN_(fpJumlah_(luar, function (o) { return o.siap; })) + ' pcs lolos QC tidak bisa dipacking, karena warna atau size-nya tidak ada di order: ' + pdE_(luar.map(function (o) { return fpKmsSebut_(m, o); }).join(", ")) + '.</p>' : "") +
    (m.d.setGalat ? '<p class="pd-cttn pd-kotak">Susunan set order ini gagal dibaca, jadi baru bisa diisi satuan.</p>' : "");
  if (siap <= 0 && !fpKmsTerisi_(m)) {
    if (ada.ada) return { isi: '<div class="fp-pmb"><div><b>Semua sudah masuk plastik</b><small>' + (S ? "Isi surat jalannya sudah dipacking semua." : "Tidak ada lagi yang lolos QC dan belum dipacking.") + '</small></div></div>' + fpKmsJadiHtml_(m) + catatan + fpKmsSemuaPacking_(), kaki: pdTombolUtama_(m, ada.karung ? "Lanjut tutup packing" : "Lanjut ke karung", ada.karung ? "fpKmsKeTutup" : "fpKmsKeKarung") };
    return { bd: "pd-rt", atas: "", siapa: "Packing, PO&#160;" + fpNoPO_(m.po, pdRupa_({ po: m.po, nama: "" }).nama), isi: (Number(t.lolos) > 0 ? pdKosong_("Tidak ada yang siap dipacking", pdN_(t.lolos) + " pcs yang lolos QC sudah dipacking atau dikirim semua.", pdTombol_("Lihat semua packing", "fpKmsLama", "")) : pdKosong_("Belum ada yang lolos QC", "Barangnya bisa dipacking sesudah lolos QC Finishing.", pdBoleh_("qc") ? pdTombol_("Periksa hasil jahit", "fpPeriksaPO", m.po) : "")) + (catatan ? '<div class="pd-form">' + catatan + '</div>' : "") };
  }
  const tabel = G.length ? fpKmsTabel_(m, H, G, kata) || G.map(function (g) {
    return fpBlok_(fpKmsNamaGrup_(g), '<span class="fp-jml"><span class="pd-num" id="fp-kms-n-' + pdE_(g.k) + '">' + fpKmsJml_(H, g) + '</span>' + fpTaut_("Semua", "fpKmsSemua", g.k, g.nama) + '</span>', '<div class="fp-dlm">' + fpKisi_(g.k, g.a, m.isi, g.nama, function (z) { return kata + pdN_(z.n) + (g.set ? " set" : ""); }) + '</div>');
  }).join("") : '<p class="pd-cttn pd-kotak">' + (m.set ? "Belum ada set yang lengkap. Barangnya bisa dipacking lewat Satuan." : "Tidak ada yang siap satuan.") + '</p>';
  return { isi: fpKmsPulih_(m.pulih && !m.sibuk && fpKmsTerisi_(m)) + '<div class="fp-pmb"><div><b class="pd-num">' + pdN_(siap) + ' pcs</b> ' + (S ? "belum dipacking" : "siap dipacking") + '</div>' + fpBtn_("Isi semua", "fpKmsSemua", "") + '</div>' +
    ((m.d.set || []).length ? '<div class="pd-seg fp-mds"><button aria-pressed="' + !!m.set + '" data-pd="fpKmsMode" data-v="1" type="button">Per set<small id="fp-kms-cs"></small></button><button aria-pressed="' + !m.set + '" data-pd="fpKmsMode" data-v="" type="button">Satuan<small id="fp-kms-cn"></small></button></div>' : "") +
    tabel + fpKmsCara_(m, H) + fpKmsJadiHtml_(m) + catatan + fpKmsSemuaPacking_(),
    kakiKls: "pd-tot fp-qk", kaki: '<div class="fp-pts" id="fp-kms-pts"></div><div id="fp-kms-tot"></div>' + pdTombolUtama_(m, "Simpan plastik", "fpKmsPlastik") };
}
function fpKmsSidik_(R) { return R.baris.map(function (b) { return b.k; }).join(","); }
function fpKmsBarisKarung_(m, R) {
  return R.baris.map(function (b) {
    return '<div class="fp-wr fp-krg"><div><b>' + pdE_(b.label) + '</b><small>' + fpKmsNomor_(b.isiPl) + ', ' + pdN_(b.pcs) + ' pcs</small></div><label class="fp-kgi"><input aria-label="Berat ' + pdE_(b.label) + '" autocomplete="off" data-fp-kg="' + pdE_(b.k) + '" enterkeyhint="next" id="fp-kms-kg-' + pdE_(b.k) + '" inputmode="decimal" maxlength="6" placeholder="0" type="text" value="' + pdE_(m.kg[b.k]) + '"><span>kg</span></label>' +
      '<div class="fp-rgk">' + fpKmsPerWarna_(m, b.isiPl).map(function (w) { return '<span><b>' + pdE_([w.gaya, w.nama].filter(Boolean).join(" ")) + '</b> ' + fpKmsSizeTeks_(w.q) + '</span>'; }).join("") + '</div></div>';
  }).join("");
}
function fpKmsKartuKarung_(m) {
  const R = fpKmsRencana_(m), a = R.baris, tutup = fpKmsKarung_(m, "Tertutup"), lihat = !a.length || m.lihatK, ket = m.dt.set || {};
  const hampa = fpKmsKarung_(m, "Terbuka").filter(function (k) { return !k.plastik && !a.some(function (b) { return b.idKarung === k.idKarung; }); });   // sisa karung yang dibuat di subtab lama: selama terbuka, packing tidak bisa ditutup
  const h = fpKmsPulih_(m.pulih && !m.sibuk && a.some(function (b) { return pdT_(m.kg[b.k]) !== ""; })) +
    (a.length ? '<div class="fp-pmb"><div><b class="pd-num">' + pdN_(fpJumlah_(a, function (b) { return b.plastik; })) + ' plastik</b><small id="fp-kms-jk">jadi ' + a.length + ' karung</small></div>' + (R.bebas ? '<label class="fp-per"><input aria-label="Plastik per karung" autocomplete="off" data-pd-qty="per" id="fp-kms-per" inputmode="numeric" maxlength="3" placeholder="' + spKmsMkBawaan_(m.dt).isi + '" type="text" value="' + pdE_(m.isi.per) + '"><span>per karung</span></label>' : "") +
      '</div><div class="fp-krs" data-sidik="' + pdE_(fpKmsSidik_(R)) + '" id="fp-kms-kr">' + fpKmsBarisKarung_(m, R) + '</div>' : "") +
    hampa.map(function (k) { return '<div class="fp-wr"><div class="fp-brs"><div><b>' + fpKmsKode_(k.no) + ' masih kosong</b><small>Packing baru bisa ditutup sesudah karung ini dibuang.</small></div>' + fpTaut_("Buang", "fpKmsBuang", k.idKarung, fpKmsKode_(k.no)) + '</div></div>'; }).join("") +
    (tutup.length ? '<div class="fp-wr">' + fpWrh_(tutup.length + " karung sudah ditutup", '<span class="fp-jml"><span class="pd-num">' + spKmsKg_(fpJumlah_(tutup, function (k) { return k.beratKg; })) + ' kg</span>' + (a.length ? fpTaut_(m.lihatK ? "Sembunyikan" : "Lihat", "fpKmsLihatK", "", "karung yang sudah ditutup") : "") + '</span>') + (lihat ? tutup.map(function (k) {
      return '<div class="fp-brs"><div><b>' + fpKmsKode_(k.no) + '</b><small>' + pdN_(k.plastik) + ' plastik, ' + pdN_(k.pcs) + ' pcs</small></div><span class="fp-jml"><span class="pd-num">' + spKmsKg_(k.beratKg) + ' kg</span>' + fpTaut_("Buka", "fpKmsBuka", k.idKarung, fpKmsKode_(k.no)) + '</span></div>';
    }).join("") : "") + '</div>' : "") + ((ket.peringatan || []).length ? '<p class="pd-cttn pd-kotak">Set yang tidak seimbang: ' + pdE_(ket.peringatan.join("; ").replace(/ -- /g, ", ")) + '.</p>' : "") +
    '<div>' + fpKmsCetak_(m, "labelplastik", "Cetak label plastik", true) + '</div>';
  if (m.tanya) return { isi: h, kaki: fpBtn_("Ubah dulu", "fpKmsTanyaBatal", "", "", !!m.sibuk) + '<button class="pd-btn pd-ut" data-pd="fpKmsKarung" data-v="tetap" type="button"' + (m.sibuk ? " disabled" : "") + '>' + (m.sibuk || "Tetap simpan") + '</button>' };
  if (!a.length) return { isi: h, kaki: pdTombolUtama_(m, "Lanjut tutup packing", "fpKmsKeTutup") };
  return { isi: h, kakiKls: "pd-tot fp-qk", kaki: '<div class="fp-pts" id="fp-kms-pts"></div><div id="fp-kms-tot"></div>' + pdTombolUtama_(m, "Tutup karung", "fpKmsKarung") };
}
function fpKmsCetak_(m, dok, nama, taut) { return '<a class="' + (taut ? "fp-tt" : "pd-btn") + '" href="/p/cetak.html?jenis=packing&amp;id=' + encodeURIComponent(m.dt.packing.idPacking) + '&amp;dok=' + dok + '" rel="noopener" target="_blank">' + nama + '</a>'; }
/** Warna kali size. Size-nya lebih dari enam di HP: satu baris per warna, supaya angkanya tidak berdesakan. */
function fpKmsMatriks_(a) {
  const u = fpUkuranUrut_(pdUnik_([].concat.apply([], a.map(function (w) { return Object.keys(w.q).filter(function (s) { return w.q[s]; }); }))));
  if (u.length > (pdLebar_() ? 10 : 6)) return '<div class="fp-wr">' + a.map(function (w) { return '<div class="fp-brs"><div><b>' + fpKmsNamaGrup_(w) + '</b><small>' + fpKmsSizeTeks_(w.q) + '</small></div><b class="pd-num">' + pdN_(w.n) + '</b></div>'; }).join("") + '</div>';
  return '<div class="fp-wr"><table class="fp-tks"><thead><tr><th>Warna</th>' + u.map(function (s) { return '<th>' + pdE_(s) + '</th>'; }).join("") + '<th>Total</th></tr></thead><tbody>' + a.map(function (w) {
    return '<tr><td><b>' + fpKmsNamaGrup_(w) + '</b></td>' + u.map(function (s) { return w.q[s] ? '<td>' + pdN_(w.q[s]) + '</td>' : '<td class="fp-nol">&#183;</td>'; }).join("") + '<td><b>' + pdN_(w.n) + '</b></td></tr>';
  }).join("") + '</tbody></table></div>';
}
function fpKmsKotak_(m) {
  const a = fpKmsUnit_(m), kr = fpKmsKarung_(m, "Tertutup"), x = function (judul, n, satuan) { return '<div>' + judul + '<b class="pd-num">' + n + (satuan ? ' <small>' + satuan + '</small>' : "") + '</b></div>'; };
  return '<div class="fp-sel3 fp-e4">' + x("Karung", pdN_(kr.length)) + x("Plastik", pdN_(a.length)) + x("Isi", pdN_(fpKmsPcs_(a)), "pcs") + x("Berat", spKmsKg_(fpJumlah_(kr, function (k) { return k.beratKg; })), "kg") + '</div>';
}
function fpKmsKartuTutup_(m) {
  const a = fpKmsUnit_(m), S = m.dt.susulan, putus = spKmsBolehPutus_(), beda = S && !S.cocok, ket = (m.dt.set || {}).peringatan || [];
  return { isi: fpKmsKotak_(m) +
    (beda ?'<p class="pd-cttn pd-kotak">Isinya belum sama dengan surat jalan ' + pdE_(S.idPengiriman) + ': ' + pdE_((S.beda || []).join("; ").replace(/ -- /g, ", ")) + '. Sesuaikan dulu plastiknya.</p>' : "") +
    fpKmsMatriks_(fpKmsPerWarna_(m, a)) + (ket.length ? '<p class="pd-cttn pd-kotak">Set yang tidak seimbang: ' + pdE_(ket.join("; ").replace(/ -- /g, ", ")) + '.</p>' : "") +
    '<div><span class="fp-tnj">Cetak untuk ditempel</span><div class="fp-ctk">' + fpKmsCetak_(m, "labelplastik", "Label plastik") + fpKmsCetak_(m, "labelkarung", "Label karung") + fpKmsCetak_(m, "list", "Packing list") + '</div><div class="fp-tts">' + fpKmsCetak_(m, "slip", "Slip isi karung", true) + fpKmsCetak_(m, "terima", "Tanda terima", true) + '</div></div>' +
    (putus ? pdIsian_("fp-kms-periksa", "Diperiksa oleh", m.periksa, "periksa", 'type="text" maxlength="60" placeholder="boleh kosong"') : '<p class="pd-cttn pd-kotak">Tinggal ditutup pemilik atau admin. Packing ini sudah menunggu di daftar pekerjaan mereka.</p>') + fpKmsSemuaPacking_(),
    kaki: fpBtn_("Kembali", "fpKmsTab", "karung", "", !!m.sibuk) + (putus ? '<button class="pd-btn pd-ut" data-pd="fpKmsTutup" type="button"' + (m.sibuk || beda ? " disabled" : "") + '>' + (m.sibuk || (S ? "Tutup dan tautkan" : "Tutup packing")) + '</button>' : fpBtn_("Selesai", "tutup", "", "pd-ut")) };
}
FP_KARTU.kemas = function (m) {
  const r = pdRupa_({ po: m.po, nama: "" }), pk = m.dt && m.dt.packing, S = m.dt && m.dt.susulan, J = m.jadi, boleh = pdBoleh_("kemas"), no = "PO&#160;" + fpNoPO_(m.po, r.nama);
  const g = { judul: pdE_(r.nama) + (r.gaya && !(m.d && fpKmsBanyak_(m)) ? ' <i>' + pdE_(r.gaya) + '</i>' : ""), siapa: (S ? "Packing susulan surat jalan " + pdE_(S.idPengiriman) : pk ? "Packing " + fpKmsKe_(pk) : m.d && boleh ? "Packing baru" : "Packing") + ", " + no, bd: "pd-form", kls: "fp-atas", lebar: true };
  if (J) return Object.assign(g, { isi: fpSelesai_(J.judul, J.teks) + (J.catatan ? '<p class="pd-cttn pd-kotak">' + pdE_(J.catatan) + '</p>' : ""), kaki: J.terbit ? fpBtn_("Selesai", "tutup") + fpBtn_("Terbitkan surat jalan", "fpKmsLama", "", "pd-ut") : fpBtn_("Selesai", "tutup", "", "pd-ut") });
  if (boleh) g.atas = fpKmsAtas_(m);
  if (m.jalan || (!m.d && !m.galat)) return Object.assign(g, { isi: spMuatHtml_(m.tunggu || "Menghitung yang siap dipacking...") });
  if (m.galat) return Object.assign(g, { bd: "pd-rt", isi: pdUlangHtml_(m.galat, "fpKmsUlang", "") });
  if (!boleh) {
    const a = fpKmsGrup_(m).filter(function (x) { return !x.set; }).map(function (x) { const q = {}; x.a.forEach(function (z) { if (z.n > 0) q[z.s] = z.n; }); return { nama: x.nama, gaya: x.gaya, q: q, n: fpJumlah_(Object.keys(q), function (s) { return q[s]; }) }; }).filter(function (x) { return x.n; });
    return Object.assign(g, { isi: (fpKmsUnit_(m).length ? fpKmsKotak_(m) + fpKmsMatriks_(fpKmsPerWarna_(m, fpKmsUnit_(m))) : "") + '<div class="fp-pmb"><div><b class="pd-num">' + pdN_(fpKmsSiapPcs_(m)) + ' pcs</b> ' + (S ? "belum dipacking" : "siap dipacking") + '</div></div>' + (a.length ? fpKmsMatriks_(a) : "") + fpLihatSaja_("gudang atau packing") + fpKmsSemuaPacking_() });
  }
  if (S && (!S.ada || S.batal)) return Object.assign(g, { atas: "", isi: '<p class="pd-cttn pd-kotak">Surat jalan ' + pdE_(S.idPengiriman) + (S.ada ? " sudah dibatalkan" : " tidak ditemukan lagi") + ', jadi packing susulan ini tidak bisa diteruskan. Batalkan packing ini dulu.</p>' + fpKmsSemuaPacking_() });
  return Object.assign(g, m.l === "karung" ? fpKmsKartuKarung_(m) : m.l === "tutup" ? fpKmsKartuTutup_(m) : fpKmsKartuPlastik_(m));
};
/** Dipanggil tiap angka diketik. Daftar karung hanya ditulis ulang kalau pembagiannya berubah, bukan karena beratnya diketik. */
FP_KARTU.kemas.hitung = function (m) {
  if (m.tanya && !m.pesan) { m.tanya = null; pdMlGambar_(); return; }   // pertanyaan set yang terbelah gugur begitu pembagian atau beratnya diubah: jawabannya hanya berlaku untuk yang ditanyakan
  const id = function (x) { return document.getElementById(x); }, p = id("fp-kms-pts"), t = id("fp-kms-tot"); if (!p || !t || !m.d) return;
  if (m.kotor) fpKmsDrafSimpan_(m);
  if (m.l === "karung") {
    const R = fpKmsRencana_(m), a = R.baris, w = id("fp-kms-kr"), s = fpKmsSidik_(R);
    if (w && w.getAttribute("data-sidik") !== s) { w.innerHTML = fpKmsBarisKarung_(m, R); w.setAttribute("data-sidik", s); id("fp-kms-jk").textContent = "jadi " + a.length + " karung"; }
    const kg = a.map(function (b) { return fpKmsKg_(m.kg[b.k]); }), aneh = a.filter(function (b, i) { return isNaN(kg[i]); }), timbang = kg.filter(function (n) { return n > 0; }).length, belum = a.length - timbang;
    document.querySelectorAll("#pd-ml [data-fp-kg]").forEach(function (i) { i.classList.toggle("fp-le", aneh.some(function (b) { return b.k === i.getAttribute("data-fp-kg"); })); });
    pdTulis_(p, aneh.length ? '<span class="pd-mrh">Berat ' + pdE_(aneh[0].label) + ' tidak terbaca atau lebih dari ' + FP_KMS_MAKS.kg + ' kg.</span>' : timbang && belum ? '<span>' + belum + ' karung belum ditimbang</span>' + fpTaut_("Tutup yang sudah saja", "fpKmsKarung", "sebagian") : "");
    pdTulis_(t, '<b class="pd-num">' + a.length + ' karung</b><br>' + (timbang ? spKmsKg_(fpJumlah_(kg)) + " kg" : "belum ditimbang"));
    return;
  }
  const H = fpKmsHitung_(m), cs = id("fp-kms-cs"), cn = id("fp-kms-cn");
  H.G.forEach(function (g) { const e = id("fp-kms-n-" + g.k); if (e) e.textContent = fpKmsJml_(H, g); });
  if (cs) { cs.textContent = H.set ? pdN_(H.set) + " set diisi" : ""; cn.textContent = H.satuan ? pdN_(H.satuan) + " pcs diisi" : ""; }
  pdTulis_(p, H.salah ? '<span class="pd-mrh">' + pdE_(H.salah) + '</span>' : "");
  pdTulis_(t, H.salah ? '<b>Belum pas</b><br>betulkan angkanya' : '<b class="pd-num">' + pdN_(H.plastik) + ' plastik</b><br>' + pdN_(H.pcs) + ' pcs');
  fpMerah_(H.merah);
};
FP_KARTU.kemas.segar = function (m) { if (!m.sibuk && !m.jalan) pdMlGambar_(false, true); };   // nama order tiba, atau lebar layarnya berganti; angkanya milik kartu ini sendiri

/* ---------- membuka, memuat, draf ---------- */

function fpKmsGambar_(m, id) { if (PD_ML === m) fpGambar_(id); }
function fpKmsKunciDraf_(po) { return "fp_draf_kemas_" + po; }
/** Angka dan berat yang sudah diketik bertahan walau HP menutup tabnya sendiri: menimbang puluhan karung bisa sejam. Kunci kirimnya ikut, supaya simpan yang jawabannya hilang tetap dikenali server. */
function fpKmsDrafSimpan_(m) {
  const ada = function (o) { const h = {}; Object.keys(o).forEach(function (k) { if (pdT_(o[k]) !== "") h[k] = o[k]; }); return h; }, isi = ada(m.isi), kg = ada(m.kg);
  try { if (Object.keys(isi).length || Object.keys(kg).length) sessionStorage.setItem(fpKmsKunciDraf_(m.po), JSON.stringify({ t: Date.now(), isi: isi, kg: kg, kunci: m.kunci })); else sessionStorage.removeItem(fpKmsKunciDraf_(m.po)); } catch (e) { /* mode privat: draf hanya di memori */ }
}
function fpKmsDrafPulih_(m) {
  let d = null; try { d = JSON.parse(sessionStorage.getItem(fpKmsKunciDraf_(m.po)) || "null"); } catch (e) { /* rusak = tidak ada */ }
  if (!d || !d.isi || !d.kg || !d.kunci || !d.t || Date.now() - d.t > SP_DRAFT_UMUR_MS) return;
  m.isi = d.isi; m.kg = d.kg; m.kunci = Object.assign(m.kunci, d.kunci); m.pulih = m.kotor = true;
}
function fpKmsBaru_(po, mau) {
  return { j: "kemas", po: po, mau: mau, l: "", d: null, dt: null, isi: {}, kg: {}, set: null, bungkus: "", status: "Normal", packer: FP_KMS.packer, pemeriksa: FP_KMS.pemeriksa, periksa: FP_KMS.pemeriksa, tanyaNama: !FP_KMS.packer, ubah: false, lihat: false, lihatK: false, batal: "",
    kunci: { buat: rjdKunciKirimBaru_(), plastik: rjdKunciKirimBaru_(), karung: rjdKunciKirimBaru_() }, tanya: null, jalan: false, tunggu: "", galat: "", sibuk: "", gantung: false, pulih: false, jadi: null, urut: 0, urutD: 0 };
}
/** mau: "siap" = dari daftar yang lolos QC (mulai di Plastik), "draf" = dari daftar yang belum ditutup (langkah pertama yang belum selesai). */
function fpKms_(po, mau) {
  const k = "kemas|" + po, l = FP_DRAF[k];
  if (l && !l.jadi && (l.sibuk || l.gantung)) { if (l.gantung) l.pesan = { t: FP_PUTUS_JARING, galat: true }; pdMlBuka_(l); return; }   // jawabannya belum pasti: jangan dibaca ulang, isiannya dikirim lagi dengan kunci yang sama
  if (l && !l.jadi && l.kotor) { l.mau = mau; l.l = ""; l.pesan = null; l.tanya = null; l.batal = ""; l.pulih = true; pdMlBuka_(l); fpKmsMuat_(l); return; }
  const m = FP_DRAF[k] = fpKmsBaru_(po, mau); fpKmsDrafPulih_(m); pdMlBuka_(m); fpKmsMuat_(m);
}
function fpKmsSiapLagi_(m) {   // batas isi yang segar menyusul di belakang layar; yang tampak sementara sudah dikurangi sendiri
  const urut = ++m.urutD;
  pdBaca_("getPackingSiap", { payload: { idPurchaseOrder: m.po } }).then(function (d) { if (m.urutD !== urut || m.jadi) return; m.d = d; if (PD_ML === m && !m.jalan && !m.sibuk && m.l === "plastik") pdMlGambar_(false, true); }, function () { /* yang lama tetap dipakai; server tetap memeriksa */ });
}
/** Membaca batas isi dan packing yang belum ditutup. Nomornya sering sudah diketahui dari daftar pekerjaan, jadi keduanya dibaca bersamaan. */
function fpKmsMuat_(m) {
  const urut = ++m.urut, D = pdData_("packing").baris.filter(function (x) { return x.kerja === "draf" && x.po === m.po; })[0], tahu = m.dt ? m.dt.packing.idPacking : D ? D.asli.idPacking : "";
  const rinci = function (id) { return pdBaca_("getDetailPacking", { payload: { idPacking: id } }); };
  m.urutD++; m.jalan = true; m.galat = ""; m.tunggu = ""; fpKmsGambar_(m);
  Promise.all([pdBaca_("getPackingSiap", { payload: { idPurchaseOrder: m.po } }), tahu ? rinci(tahu).catch(function () { return null; }) : null]).then(function (a) {
    const draf = (a[0].packing || []).filter(function (x) { return x.status === "Draft"; })[0], dt = a[1];
    if (!draf || (dt && dt.packing.idPacking === draf.idPacking && dt.packing.status === "Draft")) return [a[0], draf ? dt : null];
    return rinci(draf.idPacking).then(function (x) { return [a[0], x]; });
  }).then(function (a) {
    if (m.urut !== urut) return false;
    m.d = a[0]; m.dt = a[1]; m.jalan = false; return true;
  }, function (e) { if (m.urut !== urut) return false; m.jalan = false; m.galat = spPesanGalat_(e, "Data packing"); return true; }).then(function (baru) {
    if (!baru) return;
    if (!m.galat) fpKmsTiba_(m);
    fpKmsGambar_(m);
  });
}
function fpKmsTiba_(m) {
  const s = fpKmsSampai_(m), set = m.d.set || [];
  if (m.set === null) m.set = fpKmsGrup_(m).some(function (g) { return g.set && g.a.some(function (z) { return z.n > 0; }); });
  if (!m.bungkus) m.bungkus = set.some(function (x) { return x.bungkusTerakhir === "gabung"; }) ? "gabung" : "terpisah";
  if (!m.l) m.l = !s.ada || fpKmsTerisi_(m) || (m.mau === "siap" && fpKmsSiapPcs_(m) > 0) ? "plastik" : s.karung ? "tutup" : "karung";
  else if ((m.l === "karung" && !s.ada) || (m.l === "tutup" && !s.karung)) m.l = s.ada ? "karung" : "plastik";
}
/** Isi packing dibaca ulang sesudah menyimpan. halus = kartunya tetap tampak dan hanya tombolnya yang menunggu. */
function fpKmsRinci_(m, id, tunggu, halus, sesudah) {
  const urut = ++m.urut; if (halus) m.sibuk = tunggu; else { m.jalan = true; m.tunggu = tunggu; } fpKmsGambar_(m);
  pdBaca_("getDetailPacking", { payload: { idPacking: id } }).then(function (dt) { m.dt = dt; m.galat = ""; }, function (e) { m.galat = spPesanGalat_(e, "Isi packing"); }).then(function () {
    if (m.urut !== urut) return;
    m.jalan = false; m.sibuk = ""; if (!m.galat) { if (sesudah) sesudah(); fpKmsTiba_(m); } fpKmsGambar_(m);
  });
}

/* ---------- mengisi dan menyimpan ---------- */

function fpKmsAktif_(l) { const m = PD_ML; return m && m.j === "kemas" && m.d && !m.sibuk && !m.jalan && !m.jadi && (!l || m.l === l) ? m : null; }
function fpKmsUbah_(l, f, lihat) { return function (v) { const m = fpKmsAktif_(l); if (!m) return; m.pesan = null; if (!lihat) m.kotor = true; fpGambar_(f(m, v)); }; }
function fpKmsTolak_(m, t, id) { m.pesan = { t: t, galat: true }; fpGambar_(id); }
/** Sesudah tulisan apa pun -> true kalau kartunya masih terbuka. Daftar pekerjaan dibaca ulang sekali, begitu kartunya ditutup. */
function fpKmsTersimpan_(m, kabar) {
  m.sibuk = ""; m.gantung = false; m.kotor = fpKmsTerisi_(m) || Object.keys(m.kg).length > 0; fpKmsDrafSimpan_(m); spSesudahTulis_("kemas");
  if (PD_ML === m) { FP_KMS.basi = true; return true; }
  if (kabar) pdKabar_(kabar); pdSesudah_(PD_TURUNAN.packing); return false;
}
function fpKmsGagal_(m, r, judul) { m.sibuk = ""; m.gantung = !!r.putus; pdMlGagal_(m, judul, r.putus ? FP_PUTUS_JARING : pdT_(r.teks).replace(/ -- /g, ", ")); }
/** Batas di layar disesuaikan seketika; angka pastinya menyusul dari server. arah -1 = berkurang, 1 = kembali siap. */
function fpKmsGeser_(m, pakai, arah) {
  const geser = function (o) { if (o && pakai[o.idDetailOrder]) o.siap += arah * pakai[o.idDetailOrder].n; };
  (m.d.item || []).forEach(geser); (m.d.set || []).forEach(function (s) { s.anggota.forEach(function (a) { (a.item || []).forEach(geser); }); });
}
function fpKmsSimpanPlastik_() {
  const m = fpKmsAktif_("plastik"); if (!m) return;
  const H = fpKmsHitung_(m), pk = m.dt && m.dt.packing;
  if (!pdBoleh_("kemas")) return fpKmsTolak_(m, "Packing diisi bagian gudang atau packing.");
  if (H.salah && !m.gantung) return fpKmsTolak_(m, H.salah);
  if (!H.baris.length) return fpKmsTolak_(m, "Isi dulu jumlah yang dipacking.");
  if (!pdT_(m.packer)) { if (!m.tanyaNama) m.ubah = true; return fpKmsTolak_(m, "Tulis dulu siapa packer-nya.", "fp-kms-packer"); }
  if (H.baris.length > FP_KMS_MAKS.baris || H.plastik > FP_KMS_MAKS.plastik) return fpKmsTolak_(m, "Terlalu banyak untuk sekali simpan (" + pdN_(H.plastik) + " plastik). Simpan sebagian dulu.");
  if (!pdSesi_()) return;
  const buat = pk ? Promise.resolve({ h: { idPacking: pk.idPacking } }) : pdKirim_("buatPacking", { idPermintaan: m.kunci.buat, idPurchaseOrder: m.po, isiStandar: Math.max(H.isi, fpKmsIsiBiasa_(m)) });   // isi standar = batas atas: isi yang kecil tidak menurunkannya
  m.urutD++;   // batas isi yang dibaca sebelum ini sudah basi begitu plastiknya tersimpan
  m.sibuk = pk ? "Menyimpan plastik..." : "Membuat packing..."; pdMlPesan_(""); pdMlGambar_();
  let id = "";
  buat.then(function (r) {
    if (!r.h) return r;
    id = r.h.idPacking; if (!pk) { m.sibuk = "Menyimpan plastik..."; fpKmsGambar_(m); }
    return pdKirim_("buatPlastikBanyak", { idPermintaan: m.kunci.plastik, idPacking: id, statusBarang: m.status, isi: H.isi, packer: pdT_(m.packer), pemeriksa: pdT_(m.pemeriksa), baris: H.baris });
  }).then(function (r) {
    if (r.h) return fpKmsPlastikJadi_(m, H, r.h, id);
    if (!id && /masih punya packing Draft/.test(r.teks)) {   // orang lain membuatnya barusan: isiannya dipertahankan, batasnya dibaca ulang
      m.sibuk = ""; m.pesan = { t: "Order ini baru saja punya packing yang belum ditutup. Isianmu masih ada: tekan Simpan plastik sekali lagi untuk menambahkannya ke sana.", galat: true };
      if (PD_ML === m) fpKmsMuat_(m); return;
    }
    fpKmsGagal_(m, r, "Plastik belum tersimpan"); if (!r.putus) fpKmsSiapLagi_(m);
  });
}
function fpKmsPlastikJadi_(m, H, h, id) {
  const beda = h.sudahTercatat && (Number(h.jumlahPlastik) !== H.plastik || Number(h.pcs) !== H.pcs), n = Number(h.jumlahPlastik) || H.plastik;
  FP_KMS.packer = pdT_(m.packer); FP_KMS.pemeriksa = pdT_(m.pemeriksa); if (!pdT_(m.periksa)) m.periksa = FP_KMS.pemeriksa;
  if (!h.sudahTercatat) fpKmsGeser_(m, H.pakai, -1);
  Object.keys(m.isi).forEach(function (k) { if (k.indexOf("|") > 0) delete m.isi[k]; });
  m.kunci.plastik = rjdKunciKirimBaru_(); m.kunci.buat = rjdKunciKirimBaru_(); m.tanyaNama = m.ubah = m.pulih = false;
  m.pesan = beda ? { t: "Yang tersimpan adalah kiriman yang pertama: " + pdN_(n) + " plastik, " + pdN_(h.pcs) + " pcs. Perubahan sesudahnya tidak ikut, jadi cocokkan lagi.", galat: true } : h.info ? { t: pdT_(h.info).replace(/ -- /g, ", jadi ") } : null;
  if (!fpKmsTersimpan_(m, pdN_(n) + " plastik tersimpan. Karungnya belum diisi.")) return;
  m.l = "karung"; fpKmsRinci_(m, id, "Membagi ke karung..."); fpKmsSiapLagi_(m);
}
/** v: "" = semua karung, "sebagian" = yang sudah ditimbang saja, "tetap" = jawaban atas pertanyaan set yang terbelah. */
function fpKmsSimpanKarung_(v) {
  const m = fpKmsAktif_("karung"); if (!m) return;
  if (!pdBoleh_("kemas")) return fpKmsTolak_(m, "Packing diisi bagian gudang atau packing.");
  const sebagian = v === "sebagian" || (v === "tetap" && m.tanya && m.tanya.sebagian), a = fpKmsRencana_(m).baris.map(function (b) { return { b: b, kg: fpKmsKg_(m.kg[b.k]) }; }), kotak = function (x) { return "fp-kms-kg-" + x.b.k; };
  const aneh = a.filter(function (x) { return isNaN(x.kg); })[0], belum = a.filter(function (x) { return x.kg === 0; });
  if (aneh) return fpKmsTolak_(m, "Berat " + aneh.b.label + " tidak terbaca atau lebih dari " + FP_KMS_MAKS.kg + " kg. Pakai koma untuk desimal, misalnya 20,5.", kotak(aneh));
  if (belum.length && !sebagian) return fpKmsTolak_(m, belum.length === a.length ? "Isi dulu berat tiap karung." : belum.length > 4 ? belum.length + " karung belum ditimbang." : belum.map(function (x) { return x.b.label; }).join(", ") + " belum ditimbang.", kotak(belum[0]));
  let akhir = a.length; if (sebagian) while (akhir && !a[akhir - 1].kg) akhir--;   // karung di tengah yang belum ditimbang tetap dikirim (terbuka), supaya nomor karung sesudahnya tidak bergeser dari yang ditulis orang
  const kirim = a.slice(0, akhir).filter(function (x) { return x.kg || x.b.idPlastik.length; }).slice(0, FP_KMS_MAKS.karung), id = m.dt.packing.idPacking;
  if (!kirim.length) return fpKmsTolak_(m, "Isi dulu berat karungnya.");
  if (!pdSesi_()) return;
  const isi = { idPermintaan: m.kunci.karung, idPacking: id, baris: kirim.map(function (x) { return { idKarung: x.b.idKarung, idPlastik: x.b.idPlastik, tutup: x.kg > 0, beratKg: x.kg || "" }; }) }; if (v === "tetap") isi.abaikanPeringatan = true;
  m.sibuk = "Menyimpan karung..."; pdMlPesan_(""); pdMlGambar_();
  pdKirim_("isiKarungMassal", isi).then(function (r) {
    if (!r.h) return fpKmsGagal_(m, r, "Karung belum tersimpan");
    if (r.h.perluKonfirmasi) {
      m.sibuk = ""; m.tanya = { sebagian: sebagian }; m.pesan = { t: "Ada set yang terbelah ke karung berbeda: " + (r.h.peringatan || []).join("; ").replace(/ -- /g, ", ") + ". Tetap simpan begini?" };
      if (PD_ML === m) pdMlGambar_(); else pdKabarTetap_("Karung belum tersimpan", m.pesan.t); return;
    }
    const belumKirim = {}; a.forEach(function (x) { if (kirim.indexOf(x) === -1 && pdT_(m.kg[x.b.k])) belumKirim[x.b.k] = m.kg[x.b.k]; }); m.kg = belumKirim;   // sekalian membuang berat dari pembagian yang tidak jadi dipakai
    m.kunci.karung = rjdKunciKirimBaru_(); m.tanya = null; m.pulih = false;
    m.pesan = r.h.sudahTercatat ? { t: "Kiriman sebelumnya ternyata sudah tersimpan. Cocokkan beratnya di bawah." } : null;
    if (!fpKmsTersimpan_(m, kirim.filter(function (x) { return x.kg; }).length + " karung ditutup.")) return;
    fpKmsRinci_(m, id, "Membaca isi packing...", false, function () { m.lihatK = !!r.h.sudahTercatat; if (!r.h.sudahTercatat && fpKmsSampai_(m).karung) m.l = "tutup"; });
  });
}
/** Tindakan kecil tanpa isian (batalkan plastik, buka atau buang karung). Jawabannya tidak sampai pun isinya dibaca ulang: di situ kelihatan sudah tersimpan atau belum. */
function fpKmsTindak_(m, action, payload, kata, sesudah) {
  if (!pdBoleh_("kemas")) return fpKmsTolak_(m, "Packing diisi bagian gudang atau packing.");
  if (!pdSesi_()) return;
  const id = m.dt.packing.idPacking; m.urutD++; m.sibuk = kata; m.pesan = null; pdMlGambar_();
  pdKirim_(action, payload).then(function (r) {
    if (!r.h && !r.putus) return fpKmsGagal_(m, r, "Belum tersimpan");
    if (r.h && sesudah) sesudah(); m.batal = "";
    m.pesan = r.putus ? { t: "Jawaban server tidak sampai. Isinya dibaca ulang supaya kelihatan sudah tersimpan atau belum.", galat: true } : null;
    if (fpKmsTersimpan_(m)) { fpKmsRinci_(m, id, "Membaca ulang...", true); fpKmsSiapLagi_(m); }
  });
}
function fpKmsTutup_() {
  const m = fpKmsAktif_("tutup"); if (!m) return;
  const S = m.dt.susulan, pk = m.dt.packing, a = fpKmsUnit_(m);
  if (!spKmsBolehPutus_()) return fpKmsTolak_(m, "Packing ditutup pemilik atau admin.");
  if (S && !S.cocok) return fpKmsTolak_(m, "Isinya belum sama dengan surat jalan " + S.idPengiriman + ".");
  if (!pdSesi_()) return;
  m.sibuk = "Menutup packing..."; pdMlPesan_(""); pdMlGambar_();
  pdKirim_("tutupPacking", { idPacking: pk.idPacking, diperiksaOleh: pdT_(m.periksa) }).then(function (r) {
    if (!r.h) return fpKmsGagal_(m, r, "Packing belum ditutup");
    const isi = pdN_(a.length) + " plastik, " + pdN_(fpKmsPcs_(a)) + " pcs. ";
    m.jadi = S ? { judul: "Packing susulan ditutup", teks: isi + "Sudah tertaut ke surat jalan " + pdE_(S.idPengiriman) + ". Nomor surat jalan dan invoicenya tidak berubah." }
      : { judul: "Packing " + fpKmsKe_(pk) + " ditutup", teks: isi + "Tinggal terbitkan surat jalannya.", terbit: true };
    m.jadi.id = pk.idPacking; m.jadi.catatan = pdT_(r.h.peringatan); m.pesan = null; m.isi = {}; m.kg = {}; delete FP_DRAF["kemas|" + m.po];
    if (fpKmsTersimpan_(m, m.jadi.judul + ".")) pdMlGambar_(true);
  });
}
/** Subtab Packing yang lama, dengan order dan packing ini terpilih. */
function fpKmsLama_() {
  const m = PD_ML; if (!m || m.j !== "kemas") return;
  const po = m.po, id = m.jadi ? m.jadi.id : m.dt ? m.dt.packing.idPacking : "";
  FP_KMS.lama = FP_KMS.basi; pdMlTutup_(); fpKmsLamaKosong_(po, id); spPilihPO(po, "kemas");
}
/** Form lama dikosongkan dulu: selama datanya dimuat, isi order sebelumnya tidak boleh tampak (dan bisa ditekan) di bawah nama order yang baru. */
function fpKmsLamaKosong_(po, id) {
  const w = document.getElementById("sp-kms-isi"); if (w) w.innerHTML = '<div class="sp-card"><p class="sp-info">Memuat packing...</p></div>';
  SP_KMS.data = { idPurchaseOrder: po }; SP_KMS.detail = null; SP_KMS.mk = null; SP_KMS.pilih = id;
}

Object.assign(FP_AKSI, {
  fpKmsSiap: function (po) { fpKms_(po, "siap"); },
  fpKmsLanjut: function (po) { fpKms_(po, "draf"); },
  fpKmsDraf: function (id) { const x = pdData_("packing").baris.filter(function (y) { return y.id === id; })[0]; if (x) fpKms_(x.po, "draf"); else { pdKabar_("Packing ini sudah tidak ada di daftar. Daftarnya dimuat ulang."); pdMuatSumber_("packing", true); } },
  fpKmsPlastik: fpKmsSimpanPlastik_, fpKmsKarung: fpKmsSimpanKarung_, fpKmsTutup: fpKmsTutup_, fpKmsLama: fpKmsLama_,
  fpKmsUlang: function () { const m = PD_ML; if (m && m.j === "kemas" && !m.jalan) fpKmsMuat_(m); },
  fpKmsTab: function (l) { const m = fpKmsAktif_(); if (!m || m.l === l) return; const s = fpKmsSampai_(m); if ((l === "karung" && !s.ada) || (l === "tutup" && !s.karung)) return; m.l = l; m.pesan = null; m.tanya = null; m.batal = ""; pdMlGambar_(true); },
  fpKmsKeKarung: function () { PD_AKSI.fpKmsTab("karung"); },
  fpKmsKeTutup: function () {
    const m = fpKmsAktif_("karung"), k = m ? fpKmsKarung_(m, "Terbuka") : [];   // di sini yang masih terbuka pasti kosong: yang berisi tampil sebagai baris dengan tombol Tutup karung
    if (k.length) fpKmsTolak_(m, "Buang dulu " + k.map(function (x) { return fpKmsKode_(x.no); }).join(", ") + " yang masih kosong."); else PD_AKSI.fpKmsTab("tutup");
  },
  fpKmsMode: fpKmsUbah_("plastik", function (m, v) { m.set = v === "1"; }, true),
  fpKmsCara: fpKmsUbah_("plastik", function (m, v) { m.ubah = v === "1"; if (!m.ubah && pdT_(m.packer)) m.tanyaNama = false; return m.ubah ? "fp-kms-isi" : ""; }, true),
  fpKmsStatus: fpKmsUbah_("plastik", function (m, v) { m.status = v; }), fpKmsBungkus: fpKmsUbah_("plastik", function (m, v) { m.bungkus = v; }),
  fpKmsLihat: fpKmsUbah_("plastik", function (m) { m.lihat = !m.lihat; m.batal = ""; }, true), fpKmsLihatK: fpKmsUbah_("karung", function (m) { m.lihatK = !m.lihatK; }, true),
  /** Yang masih kosong diisi sebanyak yang siap; angka yang sudah diketik orang tidak disentuh. Semua sudah terisi = semuanya dijadikan penuh. */
  fpKmsSemua: fpKmsUbah_("plastik", function (m, k) {
    const H = fpKmsHitung_(m), a = [], pakai = {};
    Object.keys(H.pakai).forEach(function (i) { pakai[i] = H.pakai[i].n; });
    fpKmsTampil_(m, H.G).forEach(function (g) { if (!k || g.k === k) g.a.forEach(function (z) { a.push({ q: g.k + "|" + z.s, id: z.item.map(function (o) { return o.idDetailOrder; }) }); }); });
    const penuh = function (x) {   // berurutan: barang yang sama bisa dipakai beberapa set
      const v = fpAngka_(m, x.q), n = Math.max(0, Math.min.apply(null, x.id.map(function (i) { return fpKmsSiap_(m, i) - (pakai[i] || 0) + v; })));
      x.id.forEach(function (i) { pakai[i] = (pakai[i] || 0) - v + n; }); m.isi[x.q] = n ? String(n) : ""; return n;
    };
    if (!a.filter(function (x) { return !fpAngka_(m, x.q) && penuh(x); }).length) a.forEach(penuh);
  }),
  fpKmsKosong: fpKmsUbah_("", function (m) { m.isi = {}; m.kg = {}; m.pulih = false; fpKmsDrafSimpan_(m); m.kotor = false; }, true),
  fpKmsTanyaBatal: fpKmsUbah_("karung", function (m) { m.tanya = null; return "fp-kms-per"; }, true),
  fpKmsBatal: fpKmsUbah_("plastik", function (m, id) { m.batal = id; return id ? "fp-kms-btl" : ""; }, true),
  fpKmsYaBatal: function () {
    const m = fpKmsAktif_("plastik"), r = m && spKmsRentang_(m.dt.plastik || []).filter(function (x) { return x.ids[0] === m.batal; })[0]; if (!r) return;
    fpKmsTindak_(m, "batalkanPlastik", { idPacking: m.dt.packing.idPacking, idPlastik: r.ids }, "Membatalkan...", function () {
      const balik = {}; fpKmsUnit_(m).forEach(function (u) { if (r.ids.indexOf(u.idPlastik) !== -1) (u.gabung ? u.anggota : [u]).forEach(function (x) { (balik[x.idDetailOrder] = balik[x.idDetailOrder] || { n: 0 }).n += Number(x.qty) || 0; }); }); fpKmsGeser_(m, balik, 1);
    });
  },
  fpKmsBuka: function (id) { const m = fpKmsAktif_("karung"); if (m) fpKmsTindak_(m, "bukaKarung", { idKarung: id }, "Membuka karung..."); },
  fpKmsBuang: function (id) { const m = fpKmsAktif_("karung"); if (m) fpKmsTindak_(m, "batalkanKarung", { idKarung: id }, "Membuang karung..."); }
});
document.addEventListener("input", function (ev) {
  const t = ev.target, k = t && t.getAttribute ? t.getAttribute("data-fp-kg") : null, m = k === null ? null : PD_ML; if (!m || m.j !== "kemas") return;
  const v = t.value.replace(/[^\d.,]/g, ""); if (v !== t.value) t.value = v;
  if (v === "") delete m.kg[k]; else m.kg[k] = v;
  m.kotor = true; if (m.pesan) pdMlPesan_(""); PD_KARTU.kemas.hitung(m);
});
/** Daftar pekerjaan di belakang kartu, dan form lama kalau sedang tampak, dibaca ulang sekali begitu kartunya ditutup (✕, Escape, klik latar), bukan tiap langkah. */
document.addEventListener("close", function (ev) {
  if (!ev.target || ev.target.id !== "pd-ml" || !FP_KMS.basi) return;
  setTimeout(function () {   // sesudah kartunya benar-benar selesai menutup; kartu lain yang sudah terbuka menunggu giliran tutupnya
    const el = document.getElementById("pd-ml"), lama = FP_KMS.lama; if (!FP_KMS.basi || (el && el.open)) return;
    FP_KMS.basi = FP_KMS.lama = false; pdSesudah_(PD_TURUNAN.packing);
    if (!lama && window.SP_TAB === "kemas" && window.SP_PO_AKTIF) spMuatKemas_();
  }, 0);
}, true);

/* ============================================================
 * SUBTAB QC FINISHING, PACKING, DAN BAGI KE LINE
 * ============================================================
 * Keduanya dibuka dengan daftar yang sama dengan tab Pekerjaan. QC Finishing: daftarnya menggantikan form lamanya (form itu tetap dipakai QC Potong,
 * QC Jahit, dan Ringkasan QC di panel yang sama). Packing: daftarnya di atas form lama, yang tetap dipakai untuk koreksi, packing susulan, surat
 * jalan, dan penerimaan. */

const FP_PANEL = { qc: ["fp-qc", "periksa"], kemas: ["fp-kemas", "packing"] };   // subtab -> [id wadah daftarnya, sumber datanya, id form lamanya, tulisan selama memuat, tulisan kalau kosong]; tiga yang terakhir untuk "cutting" (simpro-hasil-potong.js). simpro-bagi-line.js menambah "bagi"
const FP_PANEL_JENIS = { qc: ["periksa", "tahan"], kemas: ["draf", "packing"], bagi: ["bagi"] };   // subtab -> jenis pekerjaan yang didaftar
function fpPanelEl_(t, isi) {
  let b = document.getElementById(FP_PANEL[t][0]);
  if (!b) { b = document.createElement("div"); b.id = FP_PANEL[t][0]; b.className = "pd-panel"; isi.parentNode.insertBefore(b, isi); }
  return b;
}
/** Dipanggil pdBuka_ untuk semua subtab, sesudah panelnya tampak -> true kalau form lamanya tidak perlu dimuat. */
function fpBuka_(t, lama) {
  const mk = typeof mkTabBuka_ === "function" ? mkTabBuka_(t) : undefined; if (mk !== undefined) return mk;   // tab Marker dan Gelaran: simpro-marker.js
  const qc = /^qc/.test(t), isi = document.getElementById(qc ? "qc-isi" : t === "bagi" ? "sp-form" : (FP_PANEL[t] && FP_PANEL[t][2]) || "sp-kms-isi");
  if (!isi || (!qc && !FP_PANEL[t])) return false;
  const b = fpPanelEl_(qc ? "qc" : t, isi);
  if (qc) { b.classList.toggle("hidden", t !== "qc"); isi.classList.toggle("hidden", t === "qc"); if (t !== "qc") return false; }
  if (PD_S.siap) pdMuatSumber_(FP_PANEL[t][1], false, lama && lama !== t ? PD_SEGAR_LAMA_MS : PD_SEGAR_MS);
  fpGambarPanel_(t); return qc;
}
function fpGambarPanel_(t) {
  const el = FP_PANEL[t] ? document.getElementById(FP_PANEL[t][0]) : null; if (!el) return;
  const s = FP_PANEL[t][1], D = pdData_(s), L = pdLebar_(), po = pdT_(window.SP_PO_AKTIF), kartu = function (judul, ket, isi) { return '<div class="pd-kartu pd-lg"><div class="pd-kj"><h2>' + judul + '</h2><span>' + ket + '</span></div>' + isi + '</div>'; };
  if (!PD_S.siap || !D.jam) return void pdTulis_(el, '<div class="pd-kartu">' + (D.galat ? pdUlangHtml_(D.galat, "ulang", s) : spMuatHtml_(FP_PANEL[t][3] || (t === "qc" ? "Memuat setoran..." : t === "bagi" ? "Memuat potongan yang belum dibagi..." : "Memuat yang siap dipacking..."))) + '</div>');
  const isi = function (j, a, ket) { const x = { j: j, D: D, a: a }; return kartu(ket, pdN_(pdJml_(a)) + " pcs", L ? pdTabelJenis_(x) : pdIsiJenis_(x)); };
  pdTulis_(el, FP_PANEL_JENIS[t].map(function (k) {
    const j = pdJ_(k), a = pdBarisJ_(j).sort(pdUrut_), ini = a.filter(function (x) { return x.po === po; }), lain = a.filter(function (x) { return x.po !== po; }), p = k === "periksa";
    if (t !== "qc") return po ? (ini.length ? isi(j, ini, j.n) : "") : a.length ? isi(j, a, j.n) : k === "packing" ? kartu(j.n, "", pdKosong_("Tidak ada yang menunggu", "Semua yang lolos QC sudah dipacking.")) : k === "bagi" ? kartu(j.n, "", pdKosong_("Tidak ada yang menunggu", "Semua potongan yang sudah dicatat sudah dibagi ke line.")) : k === s && FP_PANEL[t][4] ? kartu(j.n, "", pdKosong_("Tidak ada yang menunggu", FP_PANEL[t][4]) + pdTanpaGelaran_(j)) : "";   // order terpilih: form lamanya tepat di bawah, jadi order lain tidak ikut disebut
    if (!a.length) return p ? kartu(j.n, "", pdKosong_("Tidak ada yang menunggu", "Semua setoran yang sudah diterima finishing sudah diperiksa.")) : "";
    if (!po) return isi(j, a, j.n);
    return (ini.length ? isi(j, ini, p ? "Order yang dipilih" : j.n) : p ? kartu("Order yang dipilih", "", pdKosong_("Tidak ada yang menunggu diperiksa", pdE_(po), pdTombol_("Lihat sebabnya", "fpPeriksaPO", po))) : "") + (lain.length ? isi(j, lain, p ? "Order lain" : j.n + ", order lain") : "");
  }).join(""));
}

/* ---------- sambungan ---------- */

/* simpro-bagi-line.js menambah FP_PO.bagi. */
const FP_PO = { qc: fpPeriksaPO_, kemas: function (po) { fpKms_(po, "siap"); } };   // subtab lama -> kartunya untuk satu order
if (FP_ADA) (function () {
  pdJ_("periksa").buka = "fpPeriksa"; pdJ_("tahan").buka = "fpTahan"; pdJ_("packing").buka = "fpKmsSiap"; pdJ_("draf").buka = "fpKmsDraf";
  PD_TURUNAN.periksa = ["periksa", "packing"]; PD_TURUNAN.packing = ["packing"];
  const ke = PD_AKSI.ke, pilih = PD_AKSI.pilihPO, semua = PD_AKSI.semua;
  PD_AKSI.ke = function (v) { const i = v.indexOf("|"), tab = i < 0 ? v : v.slice(0, i), po = i < 0 ? "" : v.slice(i + 1); if (po && FP_PO[tab]) FP_PO[tab](po); else ke(v); };
  PD_AKSI.pilihPO = function (po) { const m = PD_ML; if (m && m.j === "pilih" && FP_PO[m.tab]) FP_PO[m.tab](po); else pilih(po); };
  PD_AKSI.semua = function (k) { semua(k); fpGambarPanel_(window.SP_TAB); };
})();
