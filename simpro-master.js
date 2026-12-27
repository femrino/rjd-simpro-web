/**
 * simpro-master.js -- halaman /p/master.html: Data Master, yaitu staf, line, klien, tarif subkon, harga aksesoris, harga kain, termin, kas, dan gaji (17 Des 2026, opsi A pilihan Femri).
 * Butuh gs >= @557 (data-master.js, data-master-harga.js, dan data-master-uang.js: getDataMaster, simpanDataMaster, statusDataMaster; `banyak` di simpanDataMaster baru ada di @557).
 *
 * SUSUNANNYA (26 Des 2026, "opsi A dengan dua tambahan" pilihan Femri): halaman depan berisi "Perlu diisi" (hilang sendiri kalau semuanya lengkap) dan daftar semua data. Di dalam satu
 * data ada pil untuk pindah ke data sekelompoknya. Satu kotak cari untuk semua data. S.macam kosong = sedang di halaman depan, di HP maupun laptop.
 * KARTU DIBACA DULU (K.ubah kosong), lalu diubah per bagian lewat tombol Ubah (BAGIAN). Yang baru, dan harga yang masih kosong, langsung terbuka isiannya.
 * HARGA YANG KOSONG DIKETIK LANGSUNG DI DAFTARNYA (S.isi) dan disimpan sekaligus; yang diketik bertahan selama berpindah data, dan disebut di halaman depan selama belum disimpan.
 *
 * Owner: semuanya. Admin: line dan klien, tanpa email kepala line dan tanpa mengubah pembayaran klien. Finance: pembayaran klien, harga, dan tarif. Termin dilihat ketiganya,
 * diubah owner.
 * Haknya dijawab server (S.data.hak) dan ditegakkan di sana; yang bukan haknya tidak dikirim sama sekali. Di sini tombolnya saja yang tidak digambar.
 *
 * Server menjawab setiap tulisan dengan isi sheet terkini, jadi sesudah menyimpan yang tergambar bukan tebakan layar. Yang dikirim hanya medan yang diubah,
 * supaya dua orang yang mengubah bagian berbeda dari klien yang sama tidak saling menimpa. Kunci kiriman terikat isian (rjdKunciIsian_).
 *
 * HARGA DAN TARIF: namanya tidak diketik, datang dari pemakaiannya (resep, marker, setoran subkon), karena beda satu huruf berarti harganya tidak terpakai. Yang berubah ditanya
 * dulu: harga baru (yang lama tetap berlaku sebelum tanggal mulainya) atau salah ketik. x.tanda dikirim balik supaya harga yang baru diganti orang lain tidak tertimpa.
 *
 * KAS DAN GAJI (UANG): rekening, kategori, aturan gaji, kalender kerja, ketentuan per orang, ejaan nama. Datang lewat permintaan sendiri (S.uang), jadi daftar yang lain tidak
 * menunggunya; kalau perannya sudah diketahui, keduanya berangkat bersamaan. Aturan gaji dan ketentuan selalu ditanya mulai periode gaji yang mana.
 *
 * Kerangkanya disusun berkas ini seperti simpro-mesin.js, karena template tidak punya cabang untuk rute ini. GAYANYA MENUMPANG simpro-mesin.css (kelas mn-,
 * id mn-app, mn-lapis, mn-pesan) ditambah simpro-master.css (kelas dm-): mengubah simpro-mesin.css berarti mengubah halaman ini juga. Semua nama JS di sini berawalan dm.
 */
const DM_OAUTH_CLIENT_ID = "1004242498410-6g4palcfo8p4kifmpkhnu1b9eaq424nl.apps.googleusercontent.com";
const DM_API_URL = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";
let DM_ID_TOKEN = null;

// ---------- kerangka ----------
function dmEl_(id) { return document.getElementById(id); }
function dmPasangKerangka_() {
  if (dmEl_("mn-wrap")) return;
  // Tautan Produksi menandai menu staf; yang tidak tertulis di sini dilengkapi rjdSusunMenu_ (simpro-global.js)
  const menu = [["/", "Beranda"], ["/p/dashboard.html", "Dashboard"], ["/p/order-list.html", "Orderan"], ["/p/produksi.html", "Produksi"], ["/p/cutting.html", "Cutting per roll"], ["/p/jadwal.html", "Jadwal Produksi"],
    ["/p/pengiriman.html", "Pengiriman"], ["/p/mesin.html", "Mesin"], ["/p/invoice.html", "Invoice"], ["/p/kas.html", "Buku Kas"], ["/p/laporan-omset.html", "Omset & HPP"], ["/p/master.html", "Data Master", true], ["/p/sop.html", "SOP Produksi"],
    ["/p/upah.html", "Upah & Gaji"], ["/p/kalkulator-harga.html", "Harga & Penawaran"], ["/p/order.html", "Form Order"], ["/p/tracking.html", "Portal Klien"], ["https://www.rjdapparel.id/", "Profil"]];
  const div = document.createElement("div");
  div.innerHTML =
    '<div class="bg-canvas"><div class="bg-gradient"></div><div class="float-shape s1"></div><div class="float-shape s2"></div></div>' +
    '<div class="db-header"><a class="logo" href="/"><span class="navy">RJD</span><span class="terra">APPAREL</span><span class="dot"></span><span class="rjd-nama-sistem">SIMPRO</span></a>' +
    '<div class="db-nav-actions"><button class="db-nav-cta hidden" id="mn-nav-logout" type="button">Keluar</button>' +
    '<details class="rjd-menu"><summary aria-label="Menu halaman" class="db-nav-icon-btn rjd-menu-btn" title="Menu halaman">' +
    '<svg fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M3 12h18"/><path d="M3 18h18"/></svg></summary>' +
    '<div class="rjd-menu-panel">' + menu.map(function (m) { return '<a href="' + m[0] + '"' + (m[2] ? ' class="rjd-active"' : "") + '>' + m[1] + '</a>'; }).join("") +
    '<hr class="rjd-menu-divider"/><button class="rjd-menu-logout" id="mn-menu-logout" type="button">Keluar</button></div></details></div></div>' +
    '<div class="mn-wrap" id="mn-wrap">' +
    '<div class="mn-kotak-login hidden" id="mn-login-box"><h2>Masuk dulu</h2><p>Halaman ini untuk owner, admin, dan finance RJD Apparel.</p>' +
    '<p class="mn-login-galat hidden" id="mn-login-pesan"></p><div id="mn-google-btn"></div></div>' +
    '<div class="mn-app hidden" id="mn-app"></div></div>';
  const frag = document.createDocumentFragment();
  while (div.firstChild) frag.appendChild(div.firstChild);
  document.body.insertBefore(frag, document.body.firstChild);
  [["dm-bar", ""], ["mn-lapis", ""], ["mn-pesan", "status"]].forEach(function (x) { const k = document.createElement("div"); k.id = x[0]; k.className = "mn-app"; if (x[1]) k.setAttribute("role", x[1]); document.body.appendChild(k); });
  dmEl_("mn-nav-logout").addEventListener("click", dmLogout);
  dmEl_("mn-menu-logout").addEventListener("click", dmLogout);
}
function dmShow_(id) { ["mn-login-box", "mn-app"].forEach(function (x) { dmEl_(x).classList.toggle("hidden", x !== id); }); }

// ---------- sesi (pola mesin/kas; sesi perangkatnya diurus simpro-global.js) ----------
function dmBacaSesi_() {
  try { const raw = localStorage.getItem("db_session"); if (!raw) return null; const d = JSON.parse(raw); if (!d.exp || d.exp * 1000 <= Date.now()) return null; return d.token; } catch (e) { return null; }
}
function dmSimpanSesi_(token) {
  try { const p = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); localStorage.setItem("db_session", JSON.stringify({ token: token, exp: p.exp })); } catch (e) { /* private mode */ }
}
function dmTampilLogin_(pesan) {
  dmShow_("mn-login-box");
  const p = dmEl_("mn-login-pesan"); p.textContent = pesan || ""; p.classList.toggle("hidden", !pesan);
  dmEl_("mn-nav-logout").classList.add("hidden");
  if (dmPasangTombolGoogle_() || dmEl_("dm-gsi")) return;
  const s = document.createElement("script");
  s.id = "dm-gsi"; s.src = "https://accounts.google.com/gsi/client"; s.async = true;
  s.onload = function () { if (!DM_ID_TOKEN) dmPasangTombolGoogle_(); };
  document.head.appendChild(s);
}
function dmHandleGoogleLogin(response) { DM_ID_TOKEN = response.credential; dmSimpanSesi_(response.credential); dmMulai(); }
function dmPasangTombolGoogle_() {
  if (typeof google === "undefined" || !google.accounts) return false;
  google.accounts.id.initialize({ client_id: DM_OAUTH_CLIENT_ID, callback: dmHandleGoogleLogin });
  const t = dmEl_("mn-google-btn"); if (t && !t.childNodes.length) google.accounts.id.renderButton(t, { theme: "outline", size: "large", width: 260 });
  return true;
}
function dmLogout() {
  DM_ID_TOKEN = null; try { localStorage.removeItem("db_session"); } catch (e) { /* private mode */ }
  if (typeof google !== "undefined" && google.accounts) google.accounts.id.disableAutoSelect();
  if (typeof dmKosongkan_ === "function") dmKosongkan_();
  dmTampilLogin_("");
}
function dmMulai() {
  if (typeof rjdJagaHalaman === "function") rjdJagaHalaman(DM_ID_TOKEN, DM_API_URL, dmMulaiIsi_); else dmMulaiIsi_();
}
function dmMulaiIsi_() { dmEl_("mn-nav-logout").classList.remove("hidden"); dmShow_("mn-app"); dmBuka_(); }

// ---------- API ----------
/** Galat jaringan DIBEDAKAN dari penolakan server: hanya yang pertama yang boleh mempertahankan kunci kiriman. */
function dmKirim_(action, payload) {
  return fetch(DM_API_URL, { method: "POST", body: JSON.stringify({ idToken: DM_ID_TOKEN, action: action, payload: payload || {} }) })
    .then(function (r) { return r.text(); }).then(null, function () { const g = new Error("Jawaban server tidak sampai, sambungannya terputus."); g.jaringan = true; throw g; })
    .then(function (teks) {
      let d; try { d = JSON.parse(teks); } catch (e) { const g = new Error("Jawaban server tidak terbaca."); g.jaringan = true; throw g; }   // halaman galat Google: tidak diketahui tercatat atau belum
      if (!d || !d.success) throw new Error((d && d.error) || "Permintaan ditolak server.");
      return d;
    });
}

// ---------- nama klien yang mirip: KEMBARAN kcKata_, kcBeda_, kcNama_ di gs klien-cocok.js (dijaga jalan252). Server memeriksanya lagi saat menyimpan. ----------
const DM_KATA_UMUM = ["pt", "cv", "ud", "pd", "tb", "toko", "butik", "boutique", "konveksi", "garment", "garmen", "apparel", "fashion", "collection", "collections",
  "koleksi", "official", "store", "shop", "brand", "clothing", "indonesia", "group", "grup", "busana", "hijab", "by", "the", "dan", "and", "ibu", "bapak", "bu", "pak", "kak", "mbak", "mas"];
function dmKata_(v) {
  const k = String(v === null || v === undefined ? "" : v).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/).filter(Boolean);
  const khas = k.filter(function (x) { return DM_KATA_UMUM.indexOf(x) === -1; }); return khas.length ? khas : k;
}
function dmBeda_(a, b, batas) {
  if (Math.abs(a.length - b.length) > batas) return batas + 1;
  let lama = []; for (let j = 0; j <= b.length; j++) lama.push(j);
  for (let i = 1; i <= a.length; i++) {
    const kini = [i]; let kecil = i;
    for (let j = 1; j <= b.length; j++) { kini[j] = Math.min(lama[j] + 1, kini[j - 1] + 1, lama[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (kini[j] < kecil) kecil = kini[j]; }
    if (kecil > batas) return batas + 1; lama = kini;
  }
  return lama[b.length];
}
/** "" | "sama" | "mirip" */
function dmNamaMirip_(a, b) {
  const ka = dmKata_(a), kb = dmKata_(b), x = ka.join(""), y = kb.join(""); if (!x || !y) return ""; if (x === y) return "sama";
  const p = x.length <= y.length ? [ka, kb, x, y] : [kb, ka, y, x];
  if (p[2].length >= 4 && (p[0].every(function (k) { return p[1].indexOf(k) !== -1; }) || p[3].indexOf(p[2]) === 0)) return "mirip";
  const batas = p[2].length >= 8 ? 2 : p[2].length >= 5 ? 1 : 0; return batas && dmBeda_(x, y, batas) <= batas ? "mirip" : "";
}

// ============================================================ layar
(function () {
"use strict";
const e = s => String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"), $ = s => document.querySelector(s), lebar = () => innerWidth >= 1000;
const GBR = { cari: ["M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14", "M20 20l-4-4"], kanan: ["M9 6l6 6l-6 6"], kiri: ["M15 6l-6 6l6 6"], tutup: ["M6 6l12 12", "M18 6L6 18"], tambah: ["M12 5v14", "M5 12h14"] };
const ik = (n, u = 18, w = 2) => `<svg aria-hidden="true" width="${u}" height="${u}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${GBR[n].map(d => `<path d="${d}"/>`).join("")}</svg>`;
const MUNCUL = " Yang baru muncul sendiri. Biaya per PO ikut berubah setelah dihitung ulang malam harinya.";
const MACAM = {
  klien: { judul: "Klien", satuan: "klien", ket: "Kontak, termin, dan batas piutang", tambah: "Tambah klien" },
  staf: { judul: "Staf", satuan: "staf", ket: "Siapa boleh masuk dan bagiannya", tambah: "Tambah staf" },
  line: { judul: "Line", satuan: "line", ket: "Tempat jahit RJD dan subkon", tambah: "Tambah line" },
  subkon: { judul: "Tarif subkon", pil: "Subkon", satuan: "pekerjaan", ket: "Ongkos jahit per pcs", asal: "Pekerjaannya dari potongan yang dibagi ke line subkon dan setorannya." + MUNCUL },
  aksesoris: { judul: "Harga aksesoris", pil: "Aksesoris", satuan: "aksesoris", ket: "Per satuan di resep artikel", asal: "Namanya dari resep artikel." + MUNCUL },
  kain: { judul: "Harga kain", pil: "Kain", satuan: "kain", ket: "Per artikel dan jenis kain", asal: "Namanya dari marker order yang kainnya dibeli RJD." + MUNCUL },
  termin: { judul: "Termin", satuan: "termin", ket: "DP, pelunasan, dan kalimat di proforma", tambah: "Tambah termin" },
  rekening: { judul: "Rekening kas", pil: "Rekening", satuan: "rekening", ket: "Bank, dompet, dan kas tunai", tambah: "Tambah rekening" },
  kategori: { judul: "Kategori kas", pil: "Kategori", satuan: "kategori", ket: "Jenis uang keluar dan masuk", tambah: "Tambah kategori" },
  aturan: { judul: "Aturan gaji", pil: "Aturan", satuan: "aturan", ket: "Premi, bonus, dan jam kerja", asal: "Angka baru berlaku mulai periode gaji yang dipilih. Periode sebelumnya tidak berubah." },
  kalender: { judul: "Kalender kerja", pil: "Kalender", satuan: "tanggal", ket: "Hari libur untuk hitungan gaji", tambah: "Tambah tanggal", lama: "yang sudah lama", asal: "Senin sampai Sabtu dihitung hari kerja dan Minggu libur. Di sini hanya yang lain dari itu. Kalender di Jadwal Produksi terpisah." },
  ketentuan: { judul: "Ketentuan per orang", pil: "Per orang", satuan: "orang", ket: "Yang beda dari aturan gaji", tambah: "Tambah orang", lama: "yang sudah ikut aturan umum", asal: "Yang namanya tidak ada di sini ikut aturan gaji." },
  ejaan: { judul: "Ejaan nama", satuan: "nama", ket: "Nama yang tertulis lain di HCM", tambah: "Tambah nama", asal: "Dipakai saat mengimpor gajian dan mencocokkan kasbon." }
};
const UANG = { rekening: 1, kategori: 1, aturan: 1, kalender: 1, ketentuan: 1, ejaan: 1 }, HARGA = { subkon: "Tarif", aksesoris: "Harga", kain: "Harga" }, DERET = [["Orang dan tempat", ["klien", "staf", "line"]], ["Harga dan syarat", ["aksesoris", "subkon", "kain", "termin"]], ["Kas", ["rekening", "kategori"]], ["Gaji", ["aturan", "kalender", "ketentuan", "ejaan"]]];
const UNTUK = [["Maklon", "Maklon"], ["CMT", "CMT"], ["Semua", "Semua order"]], LUNAS = [["SebelumKirim", "Sebelum barang dikirim", ""], ["SetelahKirim", "Sesudah dikirim", "Pakai tempo, dihitung dari tanggal surat jalan"], ["Manual", "Kesepakatan khusus", "DP-nya diisi saat menerbitkan proforma"]];
const PERAN = [["full", "Owner", "Semua halaman, termasuk gaji dan laporan pajak"], ["admin", "Admin", "Order, klien, produksi, dan invoice. Tanpa gaji"],
  ["finance", "Finance", "Invoice, kas, gaji, dan laporan pajak"], ["produksi", "Staf produksi", "Halaman produksi saja, sesuai bagiannya"]];

/* ---------- keadaan ---------- */
/* macam = data yang sedang dibuka, "" = halaman depan. seg = "belum" (harga yang kosong, diketik di daftarnya) atau "sudah"
   isi = { "aksesoris|zipper": { v: yang diketik, u: satuan yang dipilih } }, psnIsi = kenapa belum bisa disimpan
   kartu = { m, x: data yang dibuka atau null, f: isian, awal: isian semula, ubah: "" (dibaca) | kunci bagian | "baru", langsung: terbuka isiannya tanpa dibaca dulu, rw: riwayatnya dibuka,
     psn, tanya: { judul, isi, ya, lakukan }, mirip: jawaban server }
   uang = bagian kas dan gaji yang sudah datang (ikut disalin ke data), atau null */
const AWAL = () => ({ data: null, uang: null, galatU: "", muatU: false, urutU: 0, galat: "", macam: "", seg: "belum", isi: {}, psnIsi: "", cari: "", mati: false, kartu: null, sibuk: "", waktu: 0, urut: 0, y: 0 });
let S = AWAL(), jejak = false, terkunci = false, turun = null, jam = 0;

/* ---------- data ---------- */
const punya = () => DERET.flatMap(d => d[1]).filter(m => S.data[m]), hak = () => S.data.hak, bolehTambah = m => UANG[m] ? m !== "aturan" && hak().uang : m === "klien" ? hak().tambahKlien : !HARGA[m] && hak()[m], bolehUbah = m => UANG[m] ? (m === "aturan" ? hak().aturan : hak().uang) : m === "klien" ? hak().kontak || hak().bayar : HARGA[m] ? hak().harga : hak()[m];
const namaTermin = k => (S.data.pilihTermin.find(t => t[0] === k) || ["", ((S.data.termin || []).find(t => t.id === k) || { nama: k }).nama])[1], namaPeran = x => (PERAN.find(p => p[0] === x.peran) || ["", "Role tidak dikenal"])[1], namaLine = id => ((S.data.line || []).find(l => l.id === id) || { nama: id }).nama;
const rapi = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), ribu = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "."), koma = n => String(n).replace(".", ",");
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"], tg = v => { const c = /^(\d{4})-(\d\d)-(\d\d)/.exec(v); return c ? `${+c[3]} ${BULAN[c[2] - 1]}${c[1] === S.data.hariIni.slice(0, 4) ? "" : " " + c[1].slice(2)}` : v; };
/* ---------- harga, tarif, termin: menyebut ---------- */
const uang = n => { const s = String(Math.round(n * 100) / 100).split("."); return ribu(s[0]) + (s[1] ? "," + s[1] : ""); }, uangAngka = s => /^(\d+|\d{1,3}(\.\d{3})+)(,\d{1,2})?$/.test(s.trim()) ? +s.trim().replace(/\./g, "").replace(",", ".") : NaN;
const per = (m, u) => m === "subkon" ? "pcs" : m === "kain" ? (u === "yard" ? "yard" : "meter") : u || "pcs", sebutHarga = (m, h, u) => `Rp ${uang(h)} per ${per(m, u)}`, belum = m => HARGA[m] ? S.data[m].filter(x => x.perlu) : [], sebutBelum = m => `belum ada ${HARGA[m].toLowerCase()}nya`;
const satuanBeda = (m, x) => m === "aksesoris" && !!x.harga && !!x.pakai && !x.pakai.sat.includes(x.satuan);   // biaya per pcs mengalikan langsung, jadi harga per cone untuk resep per meter salah hitung
const dipakai = (m, x) => { const p = x.pakai; return !p ? "" : m === "subkon" ? (p.n ? ribu(p.n) + " pcs disetor" : ribu(p.d) + " pcs dikirim") : m === "aksesoris" ? p.n + " artikel" : p.n ? p.n + " order" : "Kain dari klien"; };
const lunas = x => x.persen === 100 ? "Lunas di muka" : x.pemicu === "SebelumKirim" ? "Sebelum barang dikirim" : x.pemicu === "SetelahKirim" ? x.tempo + " hari sesudah dikirim" : "Kesepakatan khusus";
/** Kalimat di proforma, menurut angkanya. Kata-katanya sama dengan termin bawaan (TERMIN_BAWAAN di gs master-termin.js). Belum lengkap = kosong. */
const kalimat = f => {
  const dp = +f.persen, h = +f.tempoDP, t = +f.tempo; if (f.pemicu === "Manual") return "Syarat pembayaran mengikuti kesepakatan tertulis antara RJD Apparel dan klien untuk order ini."; if (!dp || !h || !f.pemicu || f.pemicu === "SetelahKirim" && !t) return "";
  return (f.untuk === "CMT" ? "Order CMT (kain disediakan klien). " : "") + (dp === 100 ? `Pembayaran penuh dilakukan di muka, paling lambat ${h} hari kerja sejak proforma diterbitkan. Produksi dimulai setelah pembayaran diterima.`
    : `DP ${dp}% dibayar paling lambat ${h} hari kerja sejak proforma diterbitkan. Sisa pelunasan dibayar ${f.pemicu === "SebelumKirim" ? "sebelum barang dikirim" : `paling lambat ${t} hari sejak tanggal surat jalan`}.`);
};
/* ---------- kas dan gaji: menyebut ---------- */
const sebutAkun = k => ((S.data.akunBuku.find(a => a[0] === k) || [k]).slice(0, 2).join(" ")).trim(), tempat = t => (S.data.tipe.find(x => x[0] === t) || ["", "Belum ada tempatnya"])[1], arah = a => a === "Keluar" ? "Uang keluar" : "Uang masuk";
const prd = p => p > "0000 00" ? BULAN[p.slice(5) - 1] + " " + p.slice(0, 4) : "awal", HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"], hari = t => HARI[new Date(t + "T12:00:00").getDay()], diMana = x => x.lokasi || "semua lokasi";
const angkaAturan = (a, v) => a.bentuk === "jam" ? v : a.bentuk === "rp" ? ribu(v) : koma(a.bentuk === "bagian" ? Math.round(v * 10000) / 100 : v), sebutAturan = (a, v) => (a.bentuk === "rp" ? "Rp " : "") + angkaAturan(a, v) + (a.satuan ? " " + a.satuan : "");
const sebutTentu = v => [v.grade && "grade " + v.grade, v.masuk && "masuk " + v.masuk, v.penuh === "" ? "" : v.penuh === 0 ? "tidak pernah setengah hari" : "hari penuh " + koma(v.penuh) + " jam"].filter(Boolean).join(", ").replace(/^./, c => c.toUpperCase()) || "Ikut aturan umum";
/** "7.30", "7,30", "07:30" -> "07:30"; bukan jam = "". */
const jamRapi = s => { const c = /^(\d{1,2})[:.,](\d{2})$/.exec(s.trim()); return c && +c[1] < 24 && +c[2] < 60 ? c[1].padStart(2, "0") + ":" + c[2] : ""; };
/** Akun buku yang sudah ada catatannya: "" = boleh diganti, selain itu sebabnya terkunci. Server memeriksanya lagi. */
const kunciAkun = x => !x || !x.n ? "" : x.tutup ? `Ada catatannya di bulan ${prd(x.tutup.replace("-", " "))} yang sudah ditutup, jadi akun bukunya terkunci.` : hak().akunBuku ? "" : "Sudah ada catatannya, jadi akun bukunya hanya bisa diganti owner.";
const teksCari = { rekening: x => [x.nama, x.id, x.jenis, sebutAkun(x.akun)], kategori: x => [x.nama, x.ket, arah(x.arah), tempat(x.tipe), sebutAkun(x.akun)], aturan: x => [x.nama, x.kelompok, x.ket], kalender: x => [x.nama, hari(x.tgl), x.jenis, diMana(x), x.ket], ketentuan: x => [x.nama, sebutTentu(x), x.ket], ejaan: x => [x.nama, x.baku, x.ket],
  subkon: x => x.bagian, aksesoris: x => [x.nama, x.pemasok], kain: x => [x.nama, x.pemasok], termin: x => [x.id, x.nama, x.untuk, x.teks], staf: x => [x.nama, x.email, namaPeran(x), x.bagian.join(" "), x.line.map(namaLine).join(" ")], line: x => [x.nama, x.lokasi, x.kepala, x.jenis === "RJD" ? "milik rjd" : "subkon"], klien: x => [x.nama, x.id, x.kontak, x.telepon, x.email.join(" "), x.alamat, namaTermin(x.termin)] };
function dmTerimaUang(d) { const b = {}; Object.keys(UANG).concat("tipe", "akunBuku", "periode", "orang", "lokasiKerja").forEach(k => { b[k] = d[k]; }); S.uang = b; S.galatU = ""; S.urutU++; if (S.data) Object.assign(S.data, b); }
function dmTerimaData(d) {
  if (d.uang) { dmTerimaUang(d); return; } const b = {}; ["hariIni", "peran", "hak", "hariBawaan", "bagian", "lokasi", "staf", "line", "klien"].forEach(k => { b[k] = d[k]; }); b.pilihTermin = d.termin || []; b.termin = d.terminIsi;
  // yang belum ada harganya: yang paling banyak dipakai dulu, supaya yang paling berpengaruh diisi pertama
  Object.keys(HARGA).forEach(k => { if (d[k]) b[k] = d[k].slice().sort((x, y) => (y.perlu ? 1 : 0) - (x.perlu ? 1 : 0) || (x.perlu ? y.pakai.n - x.pakai.n || (y.pakai.d || 0) - (x.pakai.d || 0) : 0) || x.nama.localeCompare(y.nama, "id")); }); b.klien = (b.klien || []).slice().sort((x, y) => x.nama.localeCompare(y.nama, "id"));
  if (!b.hak.uang) S.uang = null; S.data = Object.assign(b, S.uang); S.galat = ""; S.waktu = Date.now(); S.urut++; if (S.macam && !S.data[S.macam] && !UANG[S.macam]) S.macam = "";
}

/* ---------- daftar ---------- */
const bagianTeks = x => x.peran === "produksi" ? x.bagian.join(", ") || "Semua bagian" : "";
const tanpaHarga = x => x.perlu ? '<span class="mn-lun">Belum diisi</span>' : "", kolomHarga = (m, x) => x.harga ? e(sebutHarga(m, x.harga, x.satuan)) + (satuanBeda(m, x) ? `<small class="mn-kun">Di resep per ${e(x.pakai.sat[0])}</small>` : "") : tanpaHarga(x);
const catatan = x => x.n ? ribu(x.n) + " catatan" : "";
/* laptop: tabel berkolom; HP: baris dua tingkat (baris) */
const KOLOM = {
  staf: [["Nama", 26, x => e(x.nama)], ["Email", 32, x => e(x.email)], ["Bagian", 24, x => e(bagianTeks(x)) || '<span class="mn-lun">Semua</span>'], ["Line", 18, x => e(x.line.map(namaLine).join(", "))]],
  line: [["Nama", 26, x => e(x.nama)], ["Lokasi", 20, x => e(x.lokasi)], ["Kepala line", 24, x => e(x.kepala) || '<span class="mn-lun">Belum diisi</span>'], ["Operator", 13, x => e(x.operator), 1], ["Pcs per hari", 17, x => x.kapasitas ? ribu(x.kapasitas) : '<span class="mn-kun">Belum diisi</span>', 1]],
  klien: [["Nama", 28, x => e(x.nama)], ["Kontak", 17, x => e(x.kontak)], ["Telepon", 18, x => e(x.telepon)], ["Termin", 37, x => (x.termin ? e(namaTermin(x.termin)) : '<span class="mn-kun">Belum diisi</span>') + (x.email.length ? "" : '<small class="mn-kun">Belum ada email untuk portal</small>')]],
  subkon: [["Artikel dan style", 34, x => e(x.nama)], ["Lokasi", 17, x => e(x.bagian[0])], ["Brand", 16, x => e(x.bagian[1])], ["Dipakai", 17, x => e(dipakai("subkon", x)), 1], ["Tarif per pcs", 16, x => x.harga ? "Rp " + uang(x.harga) : tanpaHarga(x), 1]],
  aksesoris: [["Nama", 31, x => e(x.nama)], ["Pemasok", 25, x => e(x.pemasok)], ["Dipakai", 15, x => e(dipakai("aksesoris", x)), 1], ["Harga", 29, x => kolomHarga("aksesoris", x), 1]],
  kain: [["Artikel", 24, x => e(x.bagian[0])], ["Jenis kain", 23, x => e(x.bagian[1])], ["Pemasok", 17, x => e(x.pemasok)], ["Dipakai", 14, x => e(dipakai("kain", x)), 1], ["Harga", 22, x => kolomHarga("kain", x), 1]],
  termin: [["Nama", 38, x => e(x.nama)], ["Kode", 9, x => e(x.id)], ["Pelunasan", 29, x => e(lunas(x))], ["Klien", 11, x => x.klien.length || "", 1], ["Order", 13, x => x.order || "", 1]],
  rekening: [["Nama", 38, x => e(x.nama)], ["Jenis", 14, x => e(x.jenis)], ["Akun buku", 28, x => e(sebutAkun(x.akun)) + (x.utama ? '<small class="mn-lun">Pembayaran klien masuk ke sini</small>' : "")], ["Dipakai", 20, x => catatan(x), 1]],
  kategori: [["Nama", 29, x => e(x.nama)], ["Keterangan", 33, x => e(x.ket)], ["Akun buku", 24, x => e(sebutAkun(x.akun))], ["Dipakai", 14, x => catatan(x), 1]],
  aturan: [["Nama", 34, x => e(x.nama)], ["Sekarang", 28, x => e(sebutAturan(x, x.nilai))], ["Berlaku sejak", 14, x => x.sejak > "0000 00" ? prd(x.sejak) : ""], ["Akan berubah", 24, x => x.nanti.length ? `${e(sebutAturan(x, x.nanti[0].v))}<small class="mn-lun">mulai ${prd(x.nanti[0].s)}</small>` : ""]],
  kalender: [["Tanggal", 20, x => e(x.nama)], ["Hari", 14, x => hari(x.tgl)], ["Jenis", 14, x => x.jenis === "Libur" ? "Libur" : "Hari kerja"], ["Berlaku di", 20, x => e(diMana(x))], ["Keterangan", 32, x => e(x.ket)]],
  ketentuan: [["Nama", 28, x => e(x.nama)], ["Ketentuan", 38, x => e(sebutTentu(x))], ["Sejak", 12, x => x.sejak > "0000 00" ? prd(x.sejak) : ""], ["Akan berubah", 22, x => x.nanti.length ? `${e(sebutTentu(x.nanti[0].v))}<small class="mn-lun">mulai ${prd(x.nanti[0].s)}</small>` : ""]],
  ejaan: [["Yang tertulis", 34, x => e(x.nama)], ["Dibaca sebagai", 33, x => x.bukan ? "" : e(x.baku)], ["Keterangan", 33, x => e(x.ket)]]
};
function baris(x, m, awal) {
  let kanan = "", bawah = "", sisi = "";
  if (m === "staf") { bawah = x.email; kanan = e(bagianTeks(x)); sisi = e(x.line.map(namaLine).join(", ")); }
  if (m === "line") { bawah = x.lokasi + (x.kepala ? ", " + x.kepala : ""); kanan = x.kapasitas ? ribu(x.kapasitas) + " <small>pcs/hari</small>" : '<span class="mn-kun">Kapasitas belum diisi</span>'; sisi = x.operator ? x.operator + " operator" : ""; }
  if (m === "klien") { bawah = x.kontak; kanan = x.termin && !x.email.length ? '<span class="mn-kun">Belum ada email</span>' : ""; sisi = x.termin ? e(namaTermin(x.termin)) : '<span class="mn-kun">Termin belum diisi</span>'; }
  if (HARGA[m]) {
    const p = e(dipakai(m, x)); bawah = m === "subkon" ? x.bagian.slice(0, 2).filter(Boolean).join(", ") : x.pemasok; kanan = x.harga ? `Rp ${uang(x.harga)} <small>/ ${e(per(m, x.satuan))}</small>` : x.perlu ? '<span class="mn-kun">Belum diisi</span>' : p; sisi = satuanBeda(m, x) ? `<span class="mn-kun">Di resep per ${e(x.pakai.sat[0])}</span>` : x.harga || x.perlu ? p : "";
  }
  if (m === "termin") { bawah = x.id + (x.order ? ", " + x.order + " order" : ""); sisi = x.klien.length ? x.klien.length + " klien" : ""; }
  if (m === "rekening") { bawah = x.jenis + (x.utama ? ", pembayaran klien masuk ke sini" : ""); kanan = catatan(x); }
  if (m === "kategori") { bawah = x.ket || sebutAkun(x.akun); kanan = catatan(x); }
  if (m === "aturan") { bawah = x.nanti.length ? `Jadi ${sebutAturan(x, x.nanti[0].v)} mulai ${prd(x.nanti[0].s)}` : x.satuan; kanan = (x.bentuk === "rp" ? "Rp " : "") + e(angkaAturan(x, x.nilai)); }
  if (m === "kalender") { bawah = [hari(x.tgl), diMana(x), x.ket].filter(Boolean).join(", "); kanan = x.jenis === "Libur" ? "Libur" : "Hari kerja"; }
  if (m === "ketentuan") bawah = sebutTentu(x) + (x.nanti.length ? `. Berubah mulai ${prd(x.nanti[0].s)}` : "");
  if (m === "ejaan") bawah = x.bukan ? x.ket : "Dibaca sebagai " + x.baku;
  if (!x.aktif && cariAktif()) kanan = '<span class="mn-lun">Nonaktif</span>';
  return `<button type="button" class="mn-r${awal ? " mn-awal" : ""}${x.aktif ? "" : " dm-redup"}" ${kanan ? "" : 'data-p="1" '}data-dm="buka" data-m="${m}" data-v="${e(x.id)}"><span class="mn-n">${e(x.nama)}</span><span class="mn-p dm-p">${kanan}</span>${ik("kanan", 16)}<span class="mn-k">${e(bawah)}</span><span class="mn-s">${sisi}</span></button>`;
}
/* ---------- harga yang kosong diketik di daftarnya ---------- */
const kunciIsi = (m, x) => m + "|" + x.id, ketikan = (m, x) => S.isi[kunciIsi(m, x)] || { v: "", u: x.satuan }, terisi = m => belum(m).filter(x => ketikan(m, x).v.trim()), diDaftar = m => HARGA[m] && bolehUbah(m) && belum(m).length > 0;
const pilihanSatuan = (m, x) => m === "kain" ? ["m", "yard"] : m === "aksesoris" && x.pakai && x.pakai.sat.length > 1 ? x.pakai.sat : [], salahKetik = v => !!v.trim() && !(uangAngka(v) > 0);
const kotak = (m, x) => { const z = ketikan(m, x), sat = e(per(m, z.u)), H = HARGA[m]; return `<div class="dm-kt"><div class="dm-rp${z.v ? " dm-ada" : ""}${salahKetik(z.v) ? " dm-slh" : ""}"><span>Rp</span><input data-h="${e(kunciIsi(m, x))}" value="${e(z.v)}" inputmode="decimal" autocomplete="off" enterkeyhint="next" aria-label="${H} ${e(x.nama)} per ${sat}">${pilihanSatuan(m, x).length ? `<button type="button" data-dm="gantisatuan" data-v="${e(kunciIsi(m, x))}" aria-label="Per ${sat}, ganti satuan">/ ${sat}</button>` : `<span>/ ${sat}</span>`}</div><small>Contoh 1.250 atau 12,5</small></div>`; };
const barisIsi = (m, x) => `<div class="dm-ir"><div><button type="button" class="dm-nm" data-dm="buka" data-m="${m}" data-v="${e(x.id)}">${e(x.nama)}</button><small>${e([dipakai(m, x)].concat(m === "subkon" ? x.bagian.slice(0, 2) : "").filter(Boolean).join(", "))}</small></div>${kotak(m, x)}</div>`;
const trIsi = (m, x) => `<tr class="dm-ti">${KOLOM[m].map((k, i, a) => `<td${k[3] ? ' class="dm-ang"' : ""}>${i === a.length - 1 ? kotak(m, x) : i ? k[2](x) : `<button type="button" class="dm-nm" data-dm="buka" data-m="${m}" data-v="${e(x.id)}">${k[2](x)}</button>`}</td>`).join("")}</tr>`;
const tr = (x, m) => `<tr data-dm="buka" data-m="${m}" data-v="${e(x.id)}">${KOLOM[m].map((k, i) => `<td${k[3] ? ' class="dm-ang"' : ""}>${i ? k[2](x) : `<button type="button" class="dm-nm" data-dm="buka" data-m="${m}" data-v="${e(x.id)}">${k[2](x)}</button>`}</td>`).join("")}</tr>`;
const tabel = (m, kel, isian) => `<table class="dm-tb"><colgroup>${KOLOM[m].map(k => `<col style="width:${k[1]}%">`).join("")}</colgroup><thead><tr>${KOLOM[m].map(k => `<th${k[3] ? ' class="dm-ang"' : ""}>${k[0]}</th>`).join("")}</tr></thead>${kel.map(k => `<tbody${k[2] ? ' class="dm-mati"' : ""}>${k[0] ? `<tr class="mn-gt"><td colspan="${KOLOM[m].length}"><b>${k[0]}</b> <span class="mn-lun">${k[1].length}</span></td></tr>` : ""}${k[1].map(x => isian ? trIsi(m, x) : tr(x, m)).join("")}</tbody>`).join("")}</table>`;
const kelompokUang = (m, isi) => m === "kategori" ? ["Keluar", "Masuk"].flatMap(a => S.data.tipe.map(t => t[0]).concat("").map(t => [arah(a) + ", " + tempat(t).toLowerCase(), isi.filter(x => x.arah === a && x.tipe === t)])) : m === "aturan" ? [...new Set(isi.map(x => x.kelompok))].map(k => [k, isi.filter(x => x.kelompok === k)])
  : m === "kalender" ? [["Hari ini dan sesudahnya", isi.filter(x => x.tgl >= S.data.hariIni)], ["Sudah lewat", isi.filter(x => x.tgl < S.data.hariIni)]] : m === "ejaan" ? [["Ejaan lain dari seseorang", isi.filter(x => !x.bukan)], ["Bukan karyawan", isi.filter(x => x.bukan)]] : [["", isi]];
/** Klien yang belum bertermin ditaruh paling atas untuk yang boleh mengisinya. */
const tanpaTermin = isi => hak().bayar && isi.some(x => x.aktif && !x.termin) ? [["Termin belum diisi", isi.filter(x => !x.termin)], ["Sudah ada terminnya", isi.filter(x => x.termin)]] : [["", isi]];
const kelompok = (m, isi) => (UANG[m] ? kelompokUang(m, isi) : m === "staf" ? PERAN.map(p => [p[1], isi.filter(x => x.peran === p[0])]).concat([["Role tidak dikenal, belum bisa masuk", isi.filter(x => !x.peran)]]) : m === "line" ? [["Milik RJD", isi.filter(x => x.jenis === "RJD")], ["Subkon", isi.filter(x => x.jenis !== "RJD")]]
  : HARGA[m] ? [[sebutBelum(m).replace("b", "B"), isi.filter(x => x.perlu)], [`Sudah ada ${HARGA[m].toLowerCase()}nya`, isi.filter(x => x.harga)], ["Belum perlu diisi", isi.filter(x => !x.harga && !x.perlu)]] : m === "klien" ? tanpaTermin(isi) : m === "termin" ? [["Order maklon", isi.filter(x => x.untuk === "Maklon")], ["Order CMT", isi.filter(x => x.untuk === "CMT")], ["Semua order", isi.filter(x => x.untuk !== "Maklon" && x.untuk !== "CMT")]] : [["", isi]]).filter(k => k[1].length);
const jumlah = m => S.data[m].filter(x => x.aktif).length, cariAktif = () => rapi(S.cari).length > 0;
function isiDaftar() {
  const m = S.macam, M = MACAM[m], ketik = diDaftar(m) && S.seg === "belum", hidup = ketik ? belum(m) : S.data[m].filter(x => x.aktif && !(diDaftar(m) && x.perlu)), mati = ketik ? [] : S.data[m].filter(x => !x.aktif);
  const kel = ketik ? [["", hidup]] : kelompok(m, hidup), LM = M.lama || "yang nonaktif"; if (lebar() && S.mati && mati.length) kel.push([LM.replace("yang n", "N").replace("yang s", "S"), mati, 1]);
  const isi = lebar() ? (kel.length ? tabel(m, kel, ketik) : "") : ketik ? hidup.map(x => barisIsi(m, x)).join("") : kel.map(k => `<div class="mn-gr">${k[0] ? `<div class="mn-g"><b>${k[0]}</b><span>${k[1].length}</span></div>` : ""}${k[1].map((x, i) => baris(x, m, !i && !k[0])).join("")}</div>`).join("");
  return (isi || `<div class="mn-ksg"><b>Belum ada ${M.satuan}</b></div>`) + (M.asal ? `<p class="dm-asal">${M.asal}</p>` : "") +
    (mati.length ? `<button type="button" class="mn-lagi" data-dm="mati">${S.mati ? "Sembunyikan" : "Lihat"} ${mati.length} ${LM}</button>${S.mati && !lebar() ? `<div class="mn-gr dm-mati">${mati.map(x => baris(x, m)).join("")}</div>` : ""}` : "");
}
const pil = () => { const d = DERET.find(z => z[1].includes(S.macam)); return `<div class="dm-pils">${d[1].filter(m => S.data[m]).map(m => `<button type="button" class="dm-pil" data-dm="macam" data-v="${m}" aria-pressed="${m === S.macam}">${MACAM[m].pil || MACAM[m].judul}${belum(m).length ? `<span class="mn-kun">${belum(m).length}</span>` : ""}</button>`).join("")}</div>`; };
const daftar = () => { const m = S.macam, M = MACAM[m], n = belum(m).length; return `<div class="dm-pindah"><button type="button" class="mn-bal" data-dm="kembali">${ik("kiri", 16, 2.2)}Data Master</button>${pil()}</div>
<div class="mn-kartu"><div class="mn-kj dm-kj"><div><h2>${M.judul}</h2><p class="mn-lun">${jumlah(m)} ${M.satuan}. ${M.ket}</p></div>${bolehTambah(m) ? `<button type="button" class="mn-btn mn-ut" data-dm="tambah">${ik("tambah", 15, 2.2)}${M.tambah}</button>` : ""}</div>${diDaftar(m) ? `<div class="dm-seg">${[["belum", `Belum ada ${HARGA[m].toLowerCase()}`, n], ["sudah", "Lainnya", jumlah(m) - n]].map(z => `<button type="button" data-dm="seg" data-v="${z[0]}" aria-pressed="${S.seg === z[0]}">${z[1]} ${z[2]}</button>`).join("")}</div>` : ""}<div id="dm-isi">${isiDaftar()}</div></div>`; };
/** Yang masih kurang, dan hanya yang boleh diisi orang ini. Kosong = kartunya tidak digambar sama sekali. */
function perluDiisi() {
  const a = DERET[1][1].filter(m => HARGA[m] && S.data[m] && bolehUbah(m)).map(m => { const b = belum(m).length, s = S.data[m].filter(x => satuanBeda(m, x)).length, k = terisi(m).length; return !b && !s ? "" : { m, judul: MACAM[m].judul, ket: [b && `${b} dari ${jumlah(m)} ${sebutBelum(m)}`, s && `${s} satuannya beda dari resep`, k && `${k} sudah diketik, belum disimpan`].filter(Boolean).join(", "), v: b ? "belum" : "sudah" }; }).filter(Boolean);
  const k = hak().bayar ? S.data.klien.filter(x => x.aktif && !x.termin) : [], harga = a.length > 0;
  if (k.length > 3) a.push({ m: "klien", judul: "Termin klien", ket: `${k.length} klien belum diisi terminnya` }); else k.forEach(x => a.push({ m: "klien", id: x.id, judul: x.nama, ket: "Klien, terminnya belum diisi" }));
  return !a.length ? "" : `<div class="mn-kartu dm-perlu"><div class="mn-kj"><div><h2>Perlu diisi</h2>${harga ? '<p class="mn-lun">Selama harganya kosong, biaya per PO belum lengkap</p>' : ""}</div></div>${a.map(p => `<button type="button" class="dm-pr" data-dm="${p.id ? "buka" : "macam"}" data-v="${e(p.id || p.m)}"${p.id ? ` data-m="${p.m}" data-u="bayar"` : ` data-s="${p.v || ""}"`}><span><b>${e(p.judul)}</b><small>${e(p.ket)}</small></span><span class="mn-btn mn-kc">${p.v === "sudah" ? "Lihat" : "Isi"}</span></button>`).join("")}</div>`;
}
const depan = () => `<div class="dm-depan">${perluDiisi()}<div class="mn-kartu dm-semua">${DERET.map(d => [d[0], d[1].filter(m => S.data[m])]).filter(d => d[1].length).map(d => `<div class="dm-gj"><b>${d[0]}</b></div><div class="dm-ubin">${d[1].map(m => `<button type="button" data-dm="macam" data-v="${m}">${MACAM[m].judul} <span>${jumlah(m) || ""}</span></button>`).join("")}</div>`).join("")}${hak().uang && !S.uang ? `<div class="dm-gj"><b>Kas dan gaji</b></div><p class="dm-nanti">${S.galatU ? e(S.galatU) + ' <button type="button" class="mn-btn mn-kc" data-dm="muatuang">Coba lagi</button>' : "Memuat..."}</p>` : ""}</div></div>`;
/** Hasil cari dari semua data. Data yang sedang dibuka ditaruh paling atas dan ditampilkan semuanya, yang lain lima dulu. Yang nonaktif ikut, di urutan belakang. */
function hasilCari() {
  const q = rapi(S.cari).split(" ").filter(Boolean), cocok = m => S.data[m].filter(x => { const t = rapi(teksCari[m](x).join(" ")); return q.every(k => t.includes(k)); }).sort((a, b) => (a.aktif ? 0 : 1) - (b.aktif ? 0 : 1)), h = punya().sort((a, b) => (b === S.macam) - (a === S.macam)).map(m => [m, cocok(m)]).filter(z => z[1].length);
  return `<div class="mn-kartu dm-hasil" id="dm-isi">${h.length ? h.map(z => { const n = z[0] === S.macam || z[1].length <= 6 || S.semuaCari === z[0] ? z[1].length : 5; return `<div class="mn-gr"><div class="mn-g"><b>${MACAM[z[0]].judul}</b><span>${z[1].length}</span></div>${z[1].slice(0, n).map(x => baris(x, z[0])).join("")}${n < z[1].length ? `<button type="button" class="mn-lagi" data-dm="semuacari" data-v="${z[0]}">Lihat semua ${z[1].length}</button>` : ""}</div>`; }).join("") : '<div class="mn-ksg"><b>Tidak ada yang cocok</b>Coba kata lain, misalnya nama klien, nomor telepon, atau nama kain.</div>'}${hak().uang && !S.uang ? `<p class="dm-nanti">Kas dan gaji belum ikut dicari, ${S.galatU ? "gagal dimuat" : "masih dimuat"}.</p>` : ""}</div>`;
}
/** Kotak carinya di luar #dm-utama: mengetik tidak pernah menggambar ulang kotaknya, jadi papan ketik HP tetap terbuka. */
const atas = () => { const n = ["klien", hak().staf && "staf", !hak().staf && hak().line && "line", hak().harga && "kain", hak().uang && "kategori"].filter(Boolean).join(", "); return `<div class="dm-atas"><h1>Data Master</h1><div class="mn-cari dm-cr">${ik("cari", 16)}<input type="search" id="dm-cari" placeholder="Cari ${n}..." aria-label="Cari di semua data master" autocomplete="off"><button type="button" id="dm-hapus" data-dm="hapuscari" aria-label="Kosongkan pencarian" hidden>${ik("tutup", 16)}</button></div></div><div id="dm-utama"></div>`; };
const bar = () => { const m = S.macam, n = !m || !HARGA[m] || cariAktif() ? 0 : terisi(m).length, H = m && HARGA[m] ? HARGA[m].toLowerCase() : ""; return n ? `<div class="dm-bar">${S.psnIsi ? `<p role="alert">${e(S.psnIsi)}</p>` : ""}<span>${n} ${H} diisi</span><button type="button" class="mn-btn" data-dm="simpanbanyak"${S.sibuk ? " disabled" : ""}>${S.sibuk === "banyak" ? "Menyimpan..." : `Simpan ${n} ${H}`}</button></div>` : ""; };

/* ---------- isian ---------- */
const fl = (nama, isi, ket) => `<label class="mn-fl"><span>${nama}</span>${isi}${ket ? `<small>${ket}</small>` : ""}</label>`, inp = (k, v, x) => `<input data-i="${k}" value="${e(v)}" autocomplete="off" ${x || ""}>`;
const pilihan = (k, v, opsi) => `<select data-i="${k}">${opsi.map(o => `<option value="${e(o[0])}"${o[0] === v ? " selected" : ""}>${e(o[1])}</option>`).join("")}</select>`;
const cip = (k, v, nama, nyala) => `<button type="button" class="dm-cip" data-dm="cip" data-k="${k}" data-v="${e(v)}" aria-pressed="${!!nyala}">${e(nama)}</button>`;
/** [label, isi, isi yang sudah berupa markup] */
const baca = a => `<dl class="dm-dl">${a.filter(Boolean).map(p => `<div><dt>${p[0]}</dt><dd>${p[2] || (p[1] ? e(p[1]) : '<span class="mn-lun">Belum diisi</span>')}</dd></div>`).join("")}</dl>`;
const KOSONG = { staf: { nama: "", email: "", peran: "", bagian: [], line: [] }, line: { nama: "", lokasi: "", jenis: "RJD", kepala: "", operator: "", kapasitas: "", email: "" }, klien: { nama: "", kontak: "", telepon: "", alamat: "", email: [], termin: "", pph: "", dasar: "", batas: "", hari: "" },
  subkon: { harga: "", catatan: "" }, aksesoris: { harga: "", satuan: "", susut: "", pemasok: "" }, kain: { harga: "", satuan: "", pemasok: "" }, termin: { nama: "", untuk: "", persen: "", tempoDP: "", pemicu: "", tempo: "", teks: "" },
  rekening: { nama: "", jenis: "", akun: "" }, kategori: { arah: "", nama: "", tipe: "", akun: "", ket: "" }, aturan: { nilai: "" }, kalender: { tgl: "", sampai: "", jenis: "", lokasi: "", ket: "" }, ketentuan: { nama: "", grade: "", masuk: "", penuh: "", ket: "" }, ejaan: { nama: "", baku: "", ket: "" } };
function isian(m, x) {
  const f = {}, d = x || KOSONG[m]; Object.keys(KOSONG[m]).forEach(k => { const v = d[k]; f[k] = Array.isArray(v) ? v.slice() : k === "nilai" ? angkaAturan(x, v) : k === "pph" || k === "susut" || k === "penuh" ? koma(v) : k === "harga" ? (v ? uang(v) : "") : k === "batas" || k === "kapasitas" ? (v ? ribu(v) : "") : String(v === undefined ? "" : v); });
  if (m === "staf") f.semua = !!x && x.peran === "produksi" && !x.bagian.length; if (m === "line") f.lokasiBaru = false; if (m === "klien") { f.bukan = []; if (!f.email.length) f.email.push(""); }
  if (HARGA[m]) { f.cara = f.mulai = ""; if (satuanBeda(m, x)) { f.harga = ""; f.satuan = x.pakai.sat[0]; } }   // angka per cone tidak ditaruh di kotak "per meter"
  if (m === "aturan" || m === "ketentuan") f.mulai = ""; if (m === "ejaan") f.bukan = x ? x.bukan : ""; if (m === "termin") f.ikut = !x || x.teks === kalimat(f); return f;
}
const akunStaf = (f, saya) => fl("Nama", inp("nama", f.nama)) + fl("Email Google", inp("email", f.email, 'type="email" inputmode="email" placeholder="nama@gmail.com"' + (saya ? " disabled" : "")), saya ? "Email akun Anda sendiri terkunci, supaya tidak terkunci di luar." : "Dipakai untuk masuk ke SIMPRO.");
function formStaf(f, K) {
  const saya = !!(K.x && K.x.saya), sewing = f.peran === "produksi" && (f.semua || f.bagian.includes("Sewing")), line = S.data.line.filter(l => l.aktif && l.jenis === "RJD" || f.line.includes(l.id)), asing = f.line.filter(id => !line.some(l => l.id === id));
  if (K.ubah === "akun") return akunStaf(f, saya);
  return (K.ubah === "hak" ? "" : akunStaf(f, false)) + `<div><span class="mn-lbl">Role</span><div class="mn-plh">${PERAN.map(p => `<button type="button" class="dm-peran" data-dm="peran" data-v="${p[0]}" aria-pressed="${f.peran === p[0]}"><b>${p[1]}</b><small>${p[2]}</small></button>`).join("")}</div></div>` +
    (f.peran === "produksi" ? `<div><span class="mn-lbl">Bagian</span><div class="dm-cips">${cip("bagian", "", "Semua bagian", f.semua)}${S.data.bagian.concat(f.bagian.filter(b => !S.data.bagian.includes(b))).map(b => cip("bagian", b, b, f.bagian.includes(b))).join("")}</div></div>` : "") +
    (sewing ? `<div><span class="mn-lbl">Line yang dipegang</span><div class="dm-cips">${cip("line", "", "Semua line", !f.line.length)}${line.map(l => cip("line", l.id, l.nama, f.line.includes(l.id))).join("")}${asing.map(id => cip("line", id, id, true)).join("")}</div></div>` : "");
}
const LOKASI_BARU = "Tulis persis seperti yang nanti dipakai di laporan harian.";
/** Line subkon yang sudah ada: laporan, setoran, dan tarif lamanya menyimpan teks lama (nama-lama.js di server). */
const rapat = s => String(s || "").trim().toLowerCase().replace(/\s+/g, " "), samaTeks = (a, b) => rapat(a) === rapat(b), subkonLama = K => !!(K.x && K.x.jenis === "Subkon" && K.f.jenis === "Subkon");
const gantiOrang = K => subkonLama(K) && K.x.kepala && K.f.kepala.trim() && !samaTeks(K.x.kepala, K.f.kepala);
const kotakSama = K => gantiOrang(K) ? `<span class="mn-lbl">Orangnya sama dengan ${e(K.x.kepala)}?</span><div class="mn-plh dm-satu">${tekan("sama", "ya", "Ya, hanya ganti nama", "Laporan lama ikut memakai nama baru", K.f.sama === "ya")}${tekan("sama", "tidak", "Tidak, orangnya ganti", "Laporan lama tetap atas nama " + e(K.x.kepala), K.f.sama === "tidak")}</div>` : "";
/** Yang terjadi pada tarif dan laporan di lokasi lama; "" = lokasinya tidak diganti. */
function ketPindah(K) {
  const x = K.x, f = K.f; if (!subkonLama(K) || !x.lokasi || !f.lokasi.trim() || samaTeks(x.lokasi, f.lokasi)) return "";
  const bersama = x.tahan ? x.lokasi : S.data.line.some(l => l.id !== x.id && samaTeks(l.lokasi, f.lokasi)) ? f.lokasi.trim() : "", n = (S.data.subkon || []).filter(t => t.harga && samaTeks(t.bagian[0], x.lokasi)).length;
  return bersama ? `${e(bersama)} juga dipakai line lain, jadi tarif dan laporan lama di ${e(x.lokasi)} tidak ikut pindah.` : `${n ? n + " tarif" : "Tarif"} dan laporan lama di ${e(x.lokasi)} ikut pindah ke nama lokasi ini.`;
}
function formLine(f, K) {
  const lok = S.data.lokasi.includes(f.lokasi) || !f.lokasi || f.lokasiBaru ? S.data.lokasi : S.data.lokasi.concat(f.lokasi);
  return fl("Nama line", inp("nama", f.nama)) + `<div><span class="mn-lbl">Jenis</span><div class="mn-plh dm-dua">${[["RJD", "Milik RJD"], ["Subkon", "Subkon"]].map(j => `<button type="button" data-dm="jenis" data-v="${j[0]}" aria-pressed="${f.jenis === j[0]}">${j[1]}</button>`).join("")}</div></div>` +
    fl("Lokasi", pilihan("lokasi", f.lokasiBaru ? "+" : f.lokasi, [["", "Pilih lokasi"]].concat(lok.map(x => [x, x]), [["+", "Lokasi baru"]])), f.lokasiBaru ? "" : ketPindah(K) || "Diambil dari laporan harian, supaya hasil jahitnya tersambung.") +
    (f.lokasiBaru ? fl("Nama lokasi baru", inp("lokasi", f.lokasi), `<span id="dm-pindah">${ketPindah(K) || LOKASI_BARU}</span>`) : "") +
    fl("Kepala line", inp("kepala", f.kepala)) + `<div id="dm-sama">${kotakSama(K)}</div>` + `<div class="mn-dua">${fl("Operator", inp("operator", f.operator, 'inputmode="numeric"'))}${fl("Kapasitas, pcs per hari", inp("kapasitas", f.kapasitas, 'inputmode="numeric"'))}</div>` +
    (hak().emailKepala ? fl("Email kepala line", inp("email", f.email, 'type="email" inputmode="email" placeholder="kosongkan kalau tidak perlu"'), "Orang ini bisa melihat upah semua operator di lokasi ini.") : "");
}
/** Klien yang namanya mirip dan belum dijawab "bukan". mirip dari server dipakai kalau daftarnya di sini sudah ketinggalan. */
const mirip = K => { const f = K.f; return K.x || !f.nama.trim() ? null : S.data.klien.find(k => !f.bukan.includes(k.id) && (dmNamaMirip_(f.nama, k.nama) || dmNamaMirip_(f.nama, k.id))) || (K.mirip && !f.bukan.includes(K.mirip.id) ? K.mirip : null); };
const kotakMirip = K => { const s = mirip(K); return s ? `<div class="dm-awas"><p><b>Sudah ada ${e(s.nama)}</b>${s.aktif ? "" : ", yang nonaktif"}${s.kontak ? ", kontaknya " + e(s.kontak) : ""}. Klien yang sama?</p><div><button type="button" class="mn-btn mn-kc" data-dm="buka" data-m="klien" data-v="${e(s.id)}">Ya, buka</button><button type="button" class="mn-btn mn-kc" data-dm="bukan" data-v="${e(s.id)}">Bukan, ini klien baru</button></div></div>` : ""; };
function formKlien(f, K) {
  const pph = [["", "Tidak dipotong"], ["0,5", "0,5%"], ["2", "2%"]]; if (f.pph && !pph.some(p => p[0] === f.pph)) pph.push([f.pph, f.pph + "%"]); const ter = S.data.pilihTermin.slice(); if (f.termin && !ter.some(t => t[0] === f.termin)) ter.push([f.termin, namaTermin(f.termin) + ", sudah tidak dipakai"]);
  const kontak = fl("Nama klien", inp("nama", f.nama)) + `<div id="dm-mirip">${kotakMirip(K)}</div><div class="mn-dua">${fl("Kontak", inp("kontak", f.kontak))}${fl("Telepon", inp("telepon", f.telepon, 'inputmode="tel"'))}</div>` + fl("Alamat", inp("alamat", f.alamat)) +
    `<div><span class="mn-lbl">Email yang bisa masuk Portal Klien</span><div class="dm-email">${f.email.map((x, i) => `<div><input data-i="email.${i}" value="${e(x)}" type="email" inputmode="email" autocomplete="off" aria-label="Email ${i + 1}" placeholder="nama@gmail.com"><button type="button" data-dm="emailhapus" data-v="${i}" aria-label="Hapus email ${i + 1}">${ik("tutup")}</button></div>`).join("")}${f.email.length < 3 ? `<button type="button" class="mn-btn mn-kc" data-dm="emailtambah">${ik("tambah", 15, 2.2)}Tambah email</button>` : ""}</div></div>`;
  const bayar = fl("Termin", pilihan("termin", f.termin, [["", "Pilih termin"]].concat(ter)), "Terisi sendiri saat order baru dibuat.") + `<div class="mn-dua">${fl("PPh dipotong", pilihan("pph", f.pph, pph))}${f.pph ? fl("Dihitung dari", pilihan("dasar", f.dasar || "total", [["total", "Total tagihan"], ["subtotal", "Subtotal"]])) : "<div></div>"}</div>` +
    `<div class="mn-dua">${fl("Batas piutang, Rp", inp("batas", f.batas, 'inputmode="numeric" placeholder="tanpa batas"'))}${fl("Tempo paling lama, hari", inp("hari", f.hari, `inputmode="numeric" placeholder="${S.data.hariBawaan}"`))}</div>`;
  if (K.ubah !== "baru") return K.ubah === "bayar" ? bayar : kontak;
  return `<div class="dm-bg"><h3>Kontak</h3>${kontak}</div>${hak().bayar ? `<div class="dm-bg"><h3>Pembayaran</h3>${bayar}</div>` : '<p class="mn-ktr">Termin dan pembayarannya diisi owner atau finance.</p>'}`;
}
const tekan = (aksi, v, judul, ket, nyala, mati) => `<button type="button" class="dm-peran" data-dm="${aksi}" data-v="${e(v)}" aria-pressed="${!!nyala}"${mati ? " disabled" : ""}><b>${judul}</b>${ket ? `<small>${ket}</small>` : ""}</button>`;
/** Harganya sungguh lain dari yang berlaku sekarang. Selagi mengetik yang belum jadi angka: bukan. */
const hargaLain = K => { const n = uangAngka(K.f.harga); return n > 0 && (n !== K.x.harga || K.f.satuan !== K.awal.satuan); };
function kotakCara(K) {
  const x = K.x, m = K.m, f = K.f; if (m === "aksesoris" || !x.harga || !hargaLain(K)) return ""; const H = HARGA[m], dulu = sebutHarga(m, x.harga, x.satuan), hariIni = x.sejak >= S.data.hariIni;
  return `<span class="mn-lbl">Kenapa berubah?</span><div class="mn-plh">${tekan("cara", "baru", H + " baru", hariIni ? `${H} yang sekarang baru berlaku hari ini` : `Sebelum tanggal mulainya tetap ${dulu}`, f.cara === "baru", hariIni)}${tekan("cara", "salah", "Salah ketik", `Semua yang memakai ${dulu} ikut dibetulkan`, f.cara === "salah")}</div>` +
    (f.cara === "baru" ? fl("Mulai berlaku", `<input type="date" data-i="mulai" value="${e(f.mulai)}" max="${S.data.hariIni}">`, m === "kain" ? "Dilihat dari tanggal ordernya." : "Dilihat dari tanggal setornya.") : "");
}
const hargaLama = (x, m) => !x.lama.length ? "" : `<div class="dm-rw"><b>${HARGA[m]} sebelumnya</b>${x.lama.map(r => `<p><span>${r.s ? e(tg(r.s)) : "Awal"}</span><span>${r.x ? `<s>${e(sebutHarga(m, r.h, r.u))}</s>, tidak dipakai` : e(sebutHarga(m, r.h, r.u))}</span></p>`).join("")}</div>`;
const awasSatuan = (m, x) => satuanBeda(m, x) ? `<div class="dm-awas"><p><b>Harganya ${e(sebutHarga(m, x.harga, x.satuan))}, padahal resepnya per ${e(x.pakai.sat[0])}.</b> Biaya per pcs salah hitung sampai harga per ${e(x.pakai.sat[0])} diisi.</p></div>` : "";
function formHarga(f, K) {
  const x = K.x, m = K.m, H = HARGA[m], sat = m === "aksesoris" && x.pakai ? x.pakai.sat : [], ket = !x.harga ? `Berlaku untuk semua ${m === "subkon" ? "setoran" : "order"}, termasuk yang lama.` : m === "aksesoris" ? "Harga terbaru dipakai untuk semua order, termasuk yang lama." : `Yang sekarang berlaku sejak ${x.sejak ? tg(x.sejak) : "awal"}.`;
  return awasSatuan(m, x) +
    (m === "kain" ? `<div class="mn-plh dm-dua">${[["m", "Per meter"], ["yard", "Per yard"]].map(s => `<button type="button" data-dm="satuan" data-v="${s[0]}" aria-pressed="${f.satuan === s[0]}">${s[1]}</button>`).join("")}</div>` : sat.length > 1 ? `<div><span class="mn-lbl">Satuan di resep</span><div class="dm-cips">${sat.map(s => `<button type="button" class="dm-cip" data-dm="satuan" data-v="${e(s)}" aria-pressed="${f.satuan === s}">${e(s)}</button>`).join("")}</div></div>` : "") +
    fl(`${H} per ${e(per(m, f.satuan))}, Rp`, inp("harga", f.harga, 'inputmode="decimal"'), e(ket)) + `<div id="dm-cara">${kotakCara(K)}</div>` +
    (m === "subkon" ? fl("Catatan", inp("catatan", f.catatan)) : m === "kain" ? fl("Pemasok", inp("pemasok", f.pemasok)) : `<div class="mn-dua">${fl("Pemasok", inp("pemasok", f.pemasok))}${fl("Susut, persen", inp("susut", f.susut, 'inputmode="decimal" placeholder="0"'))}</div>`);
}
const angkaTermin = x => [["DP", x.persen && `${x.persen}%, paling lambat ${x.tempoDP} hari kerja`], ["Pelunasan", lunas(x)]];
function formTermin(f, K) {
  const x = K.x;
  return fl("Nama termin", inp("nama", f.nama, 'placeholder="misalnya DP 40%, sisanya 30 hari"')) + `<div><span class="mn-lbl">Untuk order</span><div class="mn-plh dm-tiga">${UNTUK.map(u => `<button type="button" data-dm="untuk" data-v="${u[0]}" aria-pressed="${f.untuk === u[0]}">${u[1]}</button>`).join("")}</div></div>` +
    (x && x.order ? `<div>${baca(angkaTermin(x))}<p class="mn-ktr">Sudah dipakai ${x.order} order, jadi angkanya terkunci. Untuk syarat baru, buat termin baru lalu pilihkan ke kliennya.</p></div>`
    : `<div><span class="mn-lbl">Pelunasan</span><div class="mn-plh dm-satu">${LUNAS.map(l => tekan("pemicu", l[0], l[1], l[2], f.pemicu === l[0])).join("")}</div></div>` + (f.pemicu === "Manual" ? "" : `<div class="mn-dua">${fl("DP, persen", inp("persen", f.persen, 'inputmode="numeric"'))}${fl("Tenggat DP, hari kerja", inp("tempoDP", f.tempoDP, 'inputmode="numeric"'))}</div>`) +
      (f.pemicu === "SetelahKirim" ? fl("Tempo pelunasan, hari sesudah dikirim", inp("tempo", f.tempo, 'inputmode="numeric"')) : "")) +
    fl("Kalimat di proforma", `<textarea data-i="teks" rows="4">${e(f.teks)}</textarea>`, x && x.order ? "" : "Tersusun sendiri dari angkanya, boleh diubah.");
}
/* ---------- isian kas dan gaji ---------- */
const dua = (aksi, opsi, kini, kelas = "dm-dua") => `<div class="mn-plh ${kelas}">${opsi.map(o => `<button type="button" data-dm="${aksi}" data-v="${e(o[0])}" aria-pressed="${kini === o[0]}">${e(o[1])}</button>`).join("")}</div>`, ktr = t => t ? `<p class="mn-ktr">${e(t)}</p>` : "";
/** Pilihan akun buku untuk satu tipe ("kas" = rekening). Yang sedang dipakai tapi tidak ada di daftar tetap tertulis, supaya tidak hilang diam-diam. */
const pilihAkun = (f, tipe, x) => { const a = S.data.akunBuku.filter(k => k[2] === tipe).map(k => [k[0], k[0] + " " + k[1]]); if (x && x.akun && f.akun === x.akun && !a.some(k => k[0] === f.akun)) a.push([f.akun, sebutAkun(f.akun)]); return pilihan("akun", f.akun, [["", "Pilih akun"]].concat(a)); };
const pilihMulai = f => fl("Mulai periode gaji", pilihan("mulai", f.mulai, [["", "Pilih periode"]].concat(S.data.periode.pilihan.map(p => [p[0], p[1] + (p[0] === S.data.periode.kini ? ", bulan ini" : "")]))), "Periode sebelumnya tidak berubah.");
const perPeriode = (x, sebut) => !x ? "" : [["Akan berlaku", x.nanti], ["Sebelumnya", x.lama]].filter(d => d[1].length).map(d => `<div class="dm-rw dm-per"><b>${d[0]}</b>${d[1].map(r => `<p><span>${r.s > "0000 00" ? prd(r.s) : "Awal"}</span><span>${e(sebut(r.v))}</span></p>`).join("")}</div>`).join("");
function formRekening(f, K) {
  const x = K.x, kunci = kunciAkun(x), tunai = S.data.rekening.some(r => r.jenis === "Tunai" && r.aktif);
  return fl("Nama rekening", inp("nama", f.nama, 'placeholder="misalnya BCA Operasional"'), x ? "" : "Muncul di pilihan rekening saat mencatat kas.") + (x ? "" : `<div><span class="mn-lbl">Jenis</span>${dua("jenis", [["Bank", "Bank"], ["Dompet", "Dompet digital"]].concat(tunai ? [] : [["Tunai", "Tunai"]]), f.jenis, tunai ? "dm-dua" : "dm-tiga")}</div>`) +
    (kunci ? baca([["Akun buku", sebutAkun(x.akun)]]) + ktr(kunci) : fl("Akun buku", pilihAkun(f, "kas", x), "Tempatnya di neraca dan jurnal."));
}
function formKategori(f, K) {
  const x = K.x, kunci = x && x.sistem ? x.nama + " diisi sendiri oleh SIMPRO, jadi hanya keterangannya yang bisa diubah." : kunciAkun(x), i = f.arah === "Keluar" ? 2 : 3, po = S.data.akunBuku.find(a => a[0] === f.akun && a[2] === f.tipe);
  return (x ? "" : `<div><span class="mn-lbl">Arah uangnya</span>${dua("arah", [["Keluar", "Uang keluar"], ["Masuk", "Uang masuk"]], f.arah)}</div>`) + (x && x.sistem ? "" : fl("Nama kategori", inp("nama", f.nama, x && x.n ? "disabled" : ""), x && x.n ? `Sudah tertulis di ${ribu(x.n)} catatan, jadi namanya tidak bisa diganti.` : "")) +
    (kunci ? baca([["Tempat di laporan", tempat(x.tipe)], ["Akun buku", sebutAkun(x.akun)]]) + ktr(kunci) : !f.arah ? "" : `<div><span class="mn-lbl">Tempat di laporan</span><div class="mn-plh dm-satu">${S.data.tipe.filter(t => t[i]).map(t => tekan("tipe", t[0], t[1], t[i], f.tipe === t[0])).join("")}</div></div>` + (f.tipe ? fl("Akun buku", pilihAkun(f, f.tipe, x)) : "")) +
    (f.arah === "Keluar" && po && po[3] ? ktr("Tiap pengeluaran di kategori ini wajib menyebut PO-nya.") : "") + fl("Keterangan", inp("ket", f.ket), "Panduan singkat untuk yang mencatat kas.");
}
function formAturan(f, K) {
  const x = K.x, label = (x.bentuk === "rp" ? "Rp " : "") + (x.bentuk === "jam" ? "jam dan menit" : x.satuan);
  return fl(e(label.charAt(0).toUpperCase() + label.slice(1)), inp("nilai", f.nilai, x.bentuk === "rp" ? 'inputmode="numeric"' : 'inputmode="decimal"'), `Sekarang ${e(sebutAturan(x, x.nilai))}${x.sejak > "0000 00" ? ", sejak " + prd(x.sejak) : ""}.`) + pilihMulai(f);
}
function formKalender(f, K) {
  const x = K.x, jenis = `<div><span class="mn-lbl">Hari itu</span>${dua("jenis", [["Libur", "Libur"], ["Kerja", "Hari kerja"]], f.jenis)}</div>`, ket = fl("Keterangan", inp("ket", f.ket, 'placeholder="misalnya cuti bersama"'));
  if (x) return (x.kunci ? baca([["Hari itu", x.jenis === "Libur" ? "Libur" : "Hari kerja"]]) + ktr("Masuk periode gaji yang sudah ditetapkan, jadi tinggal keterangannya yang bisa diubah.") : jenis) + ket;
  return `<div class="mn-dua">${fl("Tanggal", `<input type="date" data-i="tgl" value="${e(f.tgl)}">`)}${fl("Sampai", `<input type="date" data-i="sampai" value="${e(f.sampai)}" min="${e(f.tgl)}">`, "Kosongkan kalau satu hari.")}</div>` + jenis + fl("Berlaku di", pilihan("lokasi", f.lokasi, [["", "Semua lokasi"]].concat(S.data.lokasiKerja.map(l => [l, l])))) + ket;
}
function formKetentuan(f, K) {
  const x = K.x, umum = id => { const a = S.data.aturan.find(y => y.id === id); return a ? angkaAturan(a, a.nilai) : ""; }, ada = S.data.ketentuan.filter(y => y.aktif).map(y => y.nama);
  return (x ? "" : fl("Nama", pilihan("nama", f.nama, [["", "Pilih orang"]].concat(S.data.orang.filter(n => !ada.includes(n)).map(n => [n, n]))))) + `<div><span class="mn-lbl">Grade skill</span><div class="dm-cips">${[["", "Dihitung sendiri"], ["A", "A"], ["B", "B"], ["C", "C"]].map(g => `<button type="button" class="dm-cip" data-dm="grade" data-v="${g[0]}" aria-pressed="${f.grade === g[0]}">${g[1]}</button>`).join("")}</div></div>` +
    `<div class="mn-dua">${fl("Jam masuk", inp("masuk", f.masuk, `inputmode="decimal" placeholder="umum, ${e(umum("jamStandar"))}"`))}${fl("Jam hari penuh", inp("penuh", f.penuh, `inputmode="decimal" placeholder="umum, ${e(umum("jamHariPenuh"))}"`))}</div>` + ktr("Yang kosong ikut aturan umum. Jam hari penuh 0 berarti tidak pernah dihitung setengah hari.") + fl("Keterangan", inp("ket", f.ket)) + pilihMulai(f);
}
function formEjaan(f, K) {
  const ket = fl("Keterangan", inp("ket", f.ket)); if (K.x) return (K.x.bukan ? ktr("Gajinya di HCM tidak diimpor.") : baca([["Dibaca sebagai", K.x.baku]])) + ket;
  return `<div><span class="mn-lbl">Namanya</span><div class="mn-plh dm-satu">${tekan("bukan", "tidak", "Ejaan lain dari seseorang", "Gajian dan kasbonnya disatukan ke orangnya", f.bukan === false)}${tekan("bukan", "ya", "Bukan karyawan", "Ada di HCM, tapi gajinya tidak diimpor", f.bukan === true)}</div></div>` +
    (f.bukan === "" ? "" : fl("Yang tertulis di HCM atau Buku Kas", inp("nama", f.nama)) + (f.bukan ? "" : fl("Dibaca sebagai", pilihan("baku", f.baku, [["", "Pilih orang"]].concat(S.data.orang.map(n => [n, n]))))) + ket);
}
const subUang = (m, x) => ({ rekening: () => x ? `Kode ${x.id}${x.n ? ", " + catatan(x) : ""}` : "Langsung bisa dipilih saat mencatat kas", kategori: () => x ? arah(x.arah) + (x.n ? ", " + catatan(x) : ", belum dipakai") : "Langsung bisa dipilih saat mencatat kas", aturan: () => x.ket || x.kelompok, kalender: () => x ? `${hari(x.tgl)}, ${diMana(x)}` : "Langsung ikut hitungan gaji",
  ketentuan: () => x ? sebutTentu(x) : "Yang tidak diisi tetap ikut aturan umum", ejaan: () => x ? (x.bukan ? "Bukan karyawan" : "Ejaan lain dari seseorang") : "Supaya gajian dan kasbonnya tidak terpisah" })[m]() + (x && !x.aktif && (m === "rekening" || m === "kategori") ? ". Nonaktif" : "");
function kakiUang(m, x) {
  if (x.sistem || x.kunci || m === "aturan" || m === "ketentuan") return ""; const tetap = !x.aktif ? "" : x.utama ? "Semua pembayaran klien masuk ke sini, jadi tidak bisa dinonaktifkan." : x.jenis === "Tunai" ? "Gajian tunai keluar dari sini, jadi tidak bisa dinonaktifkan." : "";
  return tetap ? ktr(tetap) : `<button type="button" class="mn-tt dm-mt" data-dm="status"${S.sibuk ? " disabled" : ""}>${m === "kalender" ? "Batalkan tanggal ini" : m === "ejaan" ? "Batalkan nama ini" : x.aktif ? "Nonaktifkan " + MACAM[m].satuan + " ini" : "Aktifkan lagi"}</button>`;
}
/** Nomor telepon jadi tautan hanya kalau isinya satu nomor yang utuh; dua nomor dalam satu kotak dibiarkan sebagai teks. */
const nomor = t => { const a = String(t || "").replace(/[^\d+]/g, "").replace(/^\+/, ""), b = a.replace(/^0/, "62").replace(/^8/, "628"); return /^62\d{8,12}$/.test(b) ? b : ""; };
const telepon = t => { const n = nomor(t); return n ? `${e(t)}<span class="dm-tel"><a href="https://wa.me/${n}" target="_blank" rel="noopener">WhatsApp</a><a href="tel:+${n}">Telepon</a></span>` : ""; };
/** Kartu yang dibaca dulu. Tiap bagian: { k, judul, boleh, oleh: siapa yang boleh kalau bukan orang ini, isi, bawah }. */
const BAGIAN = {
  staf: x => [{ k: "akun", judul: "Akun", boleh: true, isi: baca([["Email Google", x.email]]) }, { k: "hak", judul: "Hak masuk", boleh: !x.saya, oleh: "Role dan status akun Anda sendiri terkunci, supaya tidak terkunci di luar.",
    isi: baca([["Role", namaPeran(x)], x.peran === "produksi" && ["Bagian", bagianTeks(x)], x.peran === "produksi" && (!x.bagian.length || x.bagian.includes("Sewing")) && ["Line", x.line.map(namaLine).join(", ") || "Semua line"]]) }],
  line: x => [{ k: "isi", judul: "Line", boleh: true, isi: baca([["Jenis", x.jenis === "RJD" ? "Milik RJD" : "Subkon"], ["Lokasi", x.lokasi], ["Kepala line", x.kepala], x.lama && x.lama.kepala.concat(x.lama.lokasi).length && ["Nama lama", x.lama.kepala.concat(x.lama.lokasi).join(", ")], ["Operator", x.operator && x.operator + " orang"], ["Kapasitas", x.kapasitas && ribu(x.kapasitas) + " pcs per hari"], hak().emailKepala && ["Email kepala", x.email]]) }],
  klien: x => [{ k: "kontak", judul: "Kontak", boleh: hak().kontak, oleh: "Diubah oleh owner atau admin.", isi: baca([["Kontak", x.kontak], ["Telepon", x.telepon, telepon(x.telepon)], ["Alamat", x.alamat], ["Email portal", x.email.join(", "), x.email.length ? "" : '<span class="mn-lun">Belum ada, jadi belum bisa masuk Portal Klien</span>']]) },
    { k: "bayar", judul: "Pembayaran", boleh: hak().bayar, oleh: "Diubah oleh owner atau finance.", isi: baca([["Termin", x.termin && namaTermin(x.termin), x.termin ? "" : '<span class="mn-kun">Belum diisi</span>'], ["PPh dipotong", x.pph ? koma(x.pph) + "% dari " + (x.dasar === "subtotal" ? "subtotal" : "total tagihan") : "Tidak dipotong"], ["Batas piutang", x.batas ? "Rp " + ribu(x.batas) : "Tanpa batas"], ["Tempo paling lama", (x.hari || S.data.hariBawaan) + " hari"]]) }],
  termin: x => [{ k: "isi", judul: "Syarat", boleh: hak().termin, oleh: "Diubah oleh owner.", isi: baca([["Untuk", x.untuk === "Semua" ? "Semua order" : "Order " + x.untuk]].concat(angkaTermin(x), [["Kalimat di proforma", x.teks], x.klien.length && ["Klien", x.klien.join(", ")], x.order && ["Dipakai", x.order + " order"]])) }],
  rekening: x => [{ k: "isi", judul: "Rekening", boleh: true, isi: baca([["Jenis", x.jenis], ["Akun buku", sebutAkun(x.akun)]]) }],
  kategori: x => [{ k: "isi", judul: "Kategori", boleh: true, isi: baca([["Tempat", tempat(x.tipe)], ["Akun buku", x.akun && sebutAkun(x.akun)], ["Keterangan", x.ket]]) }],
  aturan: x => [{ k: "isi", judul: "Aturan", boleh: hak().aturan, oleh: "Diubah oleh owner.", isi: baca([["Sekarang", sebutAturan(x, x.nilai)], ["Berlaku sejak", x.sejak > "0000 00" ? prd(x.sejak) : "Awal"]]), bawah: perPeriode(x, v => sebutAturan(x, v)) }],
  kalender: x => [{ k: "isi", judul: "Tanggal", boleh: true, isi: baca([["Hari itu", x.jenis === "Libur" ? "Libur" : "Hari kerja"], ["Berlaku di", diMana(x)], ["Keterangan", x.ket]]) }],
  ketentuan: x => [{ k: "isi", judul: "Ketentuan", boleh: true, isi: baca([["Grade skill", x.grade || "Dihitung sendiri"], ["Jam masuk", x.masuk || "Ikut aturan umum"], ["Jam hari penuh", x.penuh === "" ? "Ikut aturan umum" : x.penuh === 0 ? "Tidak pernah setengah hari" : koma(x.penuh) + " jam"], ["Keterangan", x.ket]]), bawah: perPeriode(x, sebutTentu) }],
  ejaan: x => [{ k: "isi", judul: "Nama", boleh: true, isi: baca([x.bukan ? ["Di HCM", "Gajinya tidak diimpor"] : ["Dibaca sebagai", x.baku], ["Keterangan", x.ket]]) }]
};
Object.keys(HARGA).forEach(m => { BAGIAN[m] = x => [{ k: "isi", judul: HARGA[m], boleh: bolehUbah(m), isi: awasSatuan(m, x) + baca([[HARGA[m], x.harga && sebutHarga(m, x.harga, x.satuan)], x.harga && ["Berlaku sejak", x.sejak ? tg(x.sejak) : "Awal"], m === "subkon" ? ["Catatan", x.catatan] : ["Pemasok", x.pemasok], m === "aksesoris" && x.susut && ["Susut", koma(x.susut) + "%"]]), bawah: hargaLama(x, m) }]; });
/** Paling bawah kartu yang dibaca: riwayat di kiri, menonaktifkan atau membatalkan di kanan; atau kalimat kenapa tidak bisa. */
function kakiBaca(m, x) {
  const mati = t => `<button type="button" class="mn-tt dm-mt" data-dm="status"${S.sibuk ? " disabled" : ""}>${t}</button>`;
  return UANG[m] ? kakiUang(m, x) : HARGA[m] ? (x.harga && bolehUbah(m) ? `<button type="button" class="mn-tt dm-mt" data-dm="batalharga"${S.sibuk ? " disabled" : ""}>Batalkan ${HARGA[m].toLowerCase()} ini</button>` : "")
    : m === "termin" && x.aktif && hak().termin && (x.bawaan || x.klien.length) ? ktr(x.bawaan ? "Dipakai untuk klien yang terminnya belum diisi, jadi tidak bisa dinonaktifkan." : "Bisa dinonaktifkan setelah tidak ada klien yang memakainya.") : !x.saya && bolehTambah(m) ? mati(x.aktif ? "Nonaktifkan " + MACAM[m].satuan + " ini" : "Aktifkan lagi") : "";
}
function bacaKartu(K) {
  const x = K.x, kaki = kakiBaca(K.m, x), rw = x.rw.length ? `<button type="button" class="mn-tt" data-dm="riwayat" aria-expanded="${!!K.rw}">${K.rw ? "Tutup riwayat" : "Riwayat perubahan"}</button>` : "";
  return BAGIAN[K.m](x).map(b => `<div class="dm-bg"><div class="dm-bj"><h3>${b.judul}</h3>${b.boleh ? `<button type="button" class="mn-btn mn-kc" data-dm="ubah" data-v="${b.k}" aria-label="Ubah ${b.judul.toLowerCase()}">Ubah</button>` : ""}</div>${b.boleh || !b.oleh ? "" : ktr(b.oleh)}${b.isi}${b.bawah || ""}</div>`).join("") + (rw || kaki ? `<div class="dm-akhir">${rw}${kaki}</div>` : "") + (K.rw ? riwayat(x) : "");
}
const riwayat = x => !x.rw.length ? "" : `<div class="dm-rw"><b>Riwayat</b>${x.rw.map(r => `<p><span>${e(tg(r.w))}</span><span>${e(r.k === "Diubah" || r.k === "Email kepala line" ? r.r : r.k)} oleh ${e(r.o)}${r.k === "Ditambahkan" && r.r ? ". " + e(r.r) : ""}</span></p>`).join("")}</div>`;
function kartuHtml() {
  const K = S.kartu, m = K.m, M = MACAM[m], x = K.x;
  if (K.tanya) return `<div class="mn-ov" data-dm="luar"><div class="mn-md dm-tanya" role="alertdialog" aria-modal="true" aria-label="${e(K.tanya.judul)}"><header><div><h2>${e(K.tanya.judul)}</h2></div></header><div class="mn-bd"><p>${K.tanya.isi}</p></div><div class="mn-kaki"><button type="button" class="mn-btn mn-ttp" data-dm="bataltanya"${S.sibuk ? " disabled" : ""}>Tidak jadi</button><button type="button" class="mn-btn mn-ut" data-dm="yatanya"${S.sibuk ? " disabled" : ""}>${S.sibuk ? "Menyimpan..." : K.tanya.ya}</button></div></div></div>`;
  const lagi = HARGA[m] && x.perlu && berikutnya(m, x.id), dariBaca = x && K.ubah && !K.langsung, sub = dariBaca ? "Ubah " + BAGIAN[m](x).find(b => b.k === K.ubah).judul.toLowerCase() : UANG[m] ? subUang(m, x) : HARGA[m] ? [m === "subkon" ? x.bagian.slice(0, 2).filter(Boolean).join(", ") : "", dipakai(m, x) ? (m === "subkon" || !x.pakai.n ? "" : "Dipakai ") + dipakai(m, x) : "Belum dipakai"].filter(Boolean).join(". ") : m === "termin" ? (x ? x.id + (x.aktif ? "" : ". Nonaktif") : "Langsung bisa dipilihkan ke klien") : x ? (m === "klien" ? "ID " + x.id + ", tidak bisa diganti" + (x.aktif ? "" : ". Nonaktif") : x.aktif ? (m === "staf" ? namaPeran(x) : x.lokasi) : "Nonaktif") : { klien: "Setelah disimpan langsung bisa dipilih di order", staf: "Bisa langsung masuk setelah disimpan", line: "Langsung muncul saat membagi potongan" }[m];
  return `<div class="mn-ov" data-dm="luar"><div class="mn-md mn-frm dm-frm" role="dialog" aria-modal="true" aria-label="${e(x ? x.nama : M.tambah)}"><header><div><h2>${e(x ? x.nama : M.tambah)}</h2><p>${e(sub)}</p></div><button type="button" class="mn-ttp" data-dm="tutup" aria-label="Tutup">${ik("tutup", 20, 1.8)}</button></header>
<div class="mn-bd">${K.ubah ? { staf: formStaf, line: formLine, klien: formKlien, termin: formTermin, subkon: formHarga, aksesoris: formHarga, kain: formHarga, rekening: formRekening, kategori: formKategori, aturan: formAturan, kalender: formKalender, ketentuan: formKetentuan, ejaan: formEjaan }[m](K.f, K) : bacaKartu(K)}</div>
${K.psn ? `<p class="mn-psn" role="alert">${e(K.psn)}</p>` : ""}${K.ubah ? `<div class="mn-kaki">${(dariBaca ? [["batalubah", "Batal"]] : []).concat([["simpan", "Simpan"]], lagi ? [["simpanlanjut", "Simpan, lalu berikutnya"]] : []).map((b, i, a) => `<button type="button" class="mn-btn${i === a.length - 1 ? " mn-ut" : ""}" data-dm="${b[0]}"${S.sibuk ? " disabled" : ""}>${S.sibuk === "simpan" && b[0] === (K.lanjut ? "simpanlanjut" : "simpan") ? "Menyimpan..." : b[1]}</button>`).join("")}</div>` : ""}</div></div>`;
}

/* ---------- menggambar ---------- */
/** Hanya kalau isinya berubah: menggambar ulang yang sama menutup papan ketik. */
function dmPasangIsi(el, html) { if (el && el.__dm !== html) { el.innerHTML = html; el.__dm = html; } }
/** Yang diketik di daftar sudah ada di layarnya: dicatat saja, supaya gambar berikutnya (misalnya kas dan gaji baru tiba) tidak mengganti kotak yang sedang diketik. */
function dmSamakan() { dmEl_("dm-utama").__dm = daftar(); }
function dmGambarLayar() {
  const w = dmEl_("mn-app");
  if (!S.data) { dmPasangIsi(w, S.galat ? `<div class="mn-kartu mn-ksg"><b>Data master belum bisa dimuat</b>${e(S.galat)}<div><button type="button" class="mn-btn mn-ut" data-dm="muat">Coba lagi</button></div></div>` : '<div class="mn-kartu mn-ksg" role="status">Memuat data master...</div>'); return; }
  dmPasangIsi(w, atas()); dmPasangIsi(dmEl_("dm-utama"), cariAktif() ? hasilCari() : S.macam && S.data[S.macam] ? daftar() : depan()); dmPasangIsi(dmEl_("dm-bar"), bar());
  const c = dmEl_("dm-cari"); if (c.value !== S.cari) c.value = S.cari; dmEl_("dm-hapus").hidden = !S.cari;
}
function dmGambarKartu() {
  const w = dmEl_("mn-lapis"), K = S.kartu, isi = K ? K.kunci + "|" + K.ubah : "", kunci = K ? isi + (K.tanya ? "?" : "") : "", sama = w.dataset.k === kunci, g = w.querySelector(".mn-bd"); if (g && K && w.dataset.k === isi) K.y = g.scrollTop;
  dmPasangIsi(w, K && S.data ? kartuHtml() : ""); w.dataset.k = kunci; const b = w.querySelector(".mn-bd"); if (b && K && !K.tanya && K.y && b.scrollTop !== K.y) b.scrollTop = K.y;
  if (!!K !== terkunci) { terkunci = !!K; document.body.style.overflow = terkunci ? "hidden" : ""; }
  if (K && !sama) { const t = w.querySelector(".mn-ttp"); if (t) t.focus({ preventScroll: true }); }
}
function dmGambar() {
  dmGambarLayar(); dmGambarKartu();
  // satu entri riwayat peramban selama ada yang terbuka: tombol Kembali di HP menutup kartu, pencarian, atau datanya, bukan meninggalkan halaman
  if (!jejak && (S.kartu || S.macam || S.cari)) try { history.pushState({ dmMaster: 1 }, ""); jejak = true; } catch (x) { /* Kembali meninggalkan halaman */ }
}
function kabar(t) { clearTimeout(jam); dmEl_("mn-pesan").innerHTML = t ? `<span>${e(t)}</span>` : ""; if (t) jam = setTimeout(() => kabar(""), 5000); }
const gulirKe = y => setTimeout(() => scrollTo({ top: y, behavior: "instant" }), 0);

/* ---------- server ---------- */
/** Area "penggajian" hanya milik owner dan finance. Perannya sudah tersimpan waktu halaman dijaga, jadi kedua permintaan bisa berangkat bersamaan. */
const bolehGaji = () => { try { return ((rjdPeranBaca_() || {}).area || []).includes("penggajian"); } catch (x) { return false; } };
function dmMuatUang(diam) {
  const s = S, n = s.urutU; if (s.muatU) return; s.muatU = true; if (!diam) s.galatU = "";
  dmKirim_("getDataMaster", { bagian: "uang" }).then(d => { s.muatU = false; if (s !== S || S.urutU !== n || diam && (S.kartu || S.sibuk)) return; dmTerimaUang(d); if (S.data) dmGambarLayar(); }, g => { s.muatU = false; if (s !== S || diam) return; S.galatU = g.message; if (S.data) dmGambarLayar(); });   // kartu yang sedang diisi tidak disentuh
}
function dmMuat(diam, usai) {
  const s = S, n = s.urut; if (!diam) { s.galat = ""; dmGambar(); } if (bolehGaji()) dmMuatUang(!!s.uang);
  dmKirim_("getDataMaster").then(d => { if (s !== S || S.urut !== n || diam && (S.kartu && !usai || S.sibuk)) return; const awal = !S.data; dmTerimaData(d); if (S.data.hak.uang && !S.uang && !S.galatU) dmMuatUang(); if (usai) usai(); dmGambar(); if (awal && typeof rjdMasuk_ === "function") rjdMasuk_([...document.querySelectorAll("#mn-app > .dm-atas, #dm-utama > *")], { akar: "blok" }); },
    g => { if (s !== S || diam) return; S.galat = g.message; dmGambar(); });
}
/** Satu pintu semua tulisan. usai(d) berjalan sesudah isi sheet terkini dari server terpasang. */
function dmKirimUbah(rute, tanda, muatan, usai) {
  if (S.sibuk) return; const s = S, K = S.kartu, nama = "master-" + tanda, kunci = rjdKunciIsian_(nama, muatan); S.sibuk = tanda; K.psn = ""; kabar(""); dmGambar();
  dmKirim_(rute, Object.assign({ idPermintaan: kunci }, muatan)).then(d => {
    rjdKunciLepas_(nama); if (s !== S) return; S.sibuk = ""; if (d.tanya && d.tanya.kembar) { K.tanya = { judul: "Orang yang sama?", isi: `<b>${e(d.tanya.kembar)}</b> tercatat sebagai orang sendiri. Kalau disamakan, gajian dan kasbonnya masuk ke <b>${e(K.f.baku)}</b>.`, ya: "Ya, orang yang sama", lakukan: () => dmSimpanUang(K, true) }; dmGambar(); return; } if (d.tanya) { K.mirip = d.tanya; K.psn = "Jawab dulu: klien yang sama atau bukan?"; dmGambar(); return; }
    if (K.x) delete S.isi[kunciIsi(K.m, K.x)]; dmTerimaData(d); S.kartu = null; usai(d); dmGambar();
  }, g => { if (!g.jaringan) rjdKunciLepas_(nama); if (s !== S) return; S.sibuk = ""; delete K.tanya; K.psn = g.jaringan ? g.message + " Tekan lagi; tidak akan tercatat dua kali." : g.message; dmGambar(); });
}

/* ---------- menyimpan ---------- */
const emailSah = s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s), bulat = s => !s || /^(\d+|\d{1,3}(\.\d{3})+)$/.test(s);
/** Nama berikutnya yang belum ada harganya, urutannya sama dengan di daftar. */
const berikutnya = (m, id) => { const a = belum(m), i = a.findIndex(x => x.id === id); return a.length > 1 || a.length && i < 0 ? a[(i + 1) % a.length] : null; };
function periksaHarga(K) {
  const m = K.m, x = K.x, f = K.f, H = HARGA[m], t = f.harga.trim(); if (!t && (!x.harga || K.awal.harga || f.satuan !== K.awal.satuan)) return H + " belum diisi." + (K.awal.harga ? ` Kalau memang tidak dipakai lagi, tekan Batalkan ${H.toLowerCase()} ini.` : "");
  if (t && !(uangAngka(t) > 0)) return H + " diisi angka. Ribuan pakai titik, desimal pakai koma, misalnya 1.250 atau 12,5."; if (f.susut && !(/^\d+(,\d+)?$/.test(f.susut.trim()) && parseFloat(f.susut.replace(",", ".")) <= 50)) return "Susut diisi persen, 0 sampai 50.";
  if (!kotakCara(K)) return ""; if (!f.cara) return `Pilih dulu: ${H.toLowerCase()} baru, atau salah ketik.`; if (f.cara === "salah") return ""; if (!f.mulai) return "Isi dulu tanggal mulai berlakunya."; if (f.mulai > S.data.hariIni) return "Tanggal mulainya paling lambat hari ini.";
  return x.sejak && f.mulai <= x.sejak ? `${H} yang sekarang berlaku sejak ${tg(x.sejak)}. Tanggal yang baru harus sesudahnya, atau pilih Salah ketik.` : "";
}
function periksaUang(K) {
  const m = K.m, f = K.f, x = K.x, v = k => f[k].trim(), angka = (s, maks) => /^\d+(,\d{1,2})?$/.test(s) && parseFloat(s.replace(",", ".")) <= maks;
  if (m === "aturan") { const t = v("nilai"); if (!t) return x.nama + " belum diisi."; if (x.bentuk === "jam" ? !jamRapi(t) : x.bentuk === "rp" ? !bulat(t) : !angka(t, x.maks)) return x.nama + (x.bentuk === "jam" ? " diisi jam dan menit, misalnya 07:30." : x.bentuk === "rp" ? " diisi angka bulat." : ` diisi angka, paling besar ${x.maks}.`); }
  if (m === "ketentuan") { if (!f.nama) return "Pilih dulu orangnya."; if (v("masuk") && !jamRapi(v("masuk"))) return "Jam masuk diisi jam dan menit, misalnya 07:30."; if (v("penuh") && !angka(v("penuh"), 24)) return "Jam hari penuh diisi angka, paling besar 24."; if (!x && !f.grade && !v("masuk") && !v("penuh")) return "Isi paling tidak satu: grade, jam masuk, atau jam hari penuh."; }
  if (m === "aturan" || m === "ketentuan") return f.mulai ? "" : "Pilih dulu mulai periode gaji yang mana.";
  if (m === "kalender") return x ? "" : !f.tgl ? "Isi dulu tanggalnya." : f.sampai && f.sampai < f.tgl ? "Tanggal sampainya lebih awal dari tanggal mulainya." : !f.jenis ? "Pilih dulu: libur atau hari kerja." : "";
  if (m === "ejaan") return x ? "" : f.bukan === "" ? "Pilih dulu: ejaan lain dari seseorang, atau bukan karyawan." : !v("nama") ? "Nama yang tertulis belum diisi." : !f.bukan && !f.baku ? "Pilih dulu orangnya." : "";
  if (m === "kategori" && !f.arah) return "Pilih dulu: uang keluar atau uang masuk."; if (!v("nama")) return "Nama wajib diisi."; if (x && f.akun === x.akun && (m === "rekening" || f.tipe === x.tipe)) return "";
  return m === "rekening" && !x && !f.jenis ? "Pilih dulu jenis rekeningnya." : m === "kategori" && !f.tipe ? "Pilih dulu tempatnya di laporan." : !f.akun ? "Pilih dulu akun bukunya." : "";
}
function dmPeriksa(K) {
  if (HARGA[K.m]) return periksaHarga(K); if (UANG[K.m]) return periksaUang(K);
  const m = K.m, f = K.f, lain = S.data[m].filter(x => !K.x || x.id !== K.x.id), nama = f.nama.trim(); if (!nama) return "Nama wajib diisi.";
  const s = lain.find(x => x.nama.toLowerCase().replace(/\s+/g, " ") === nama.toLowerCase().replace(/\s+/g, " ")); if (s && (!K.x || f.nama !== K.awal.nama)) return s.nama + " sudah ada" + (s.aktif ? ". Pakai yang sudah ada, atau bedakan namanya." : ", yang nonaktif. Aktifkan lagi saja, atau bedakan namanya.");
  if (m === "staf") {
    const em = f.email.trim().toLowerCase(); if (!emailSah(em)) return "Email Google wajib diisi lengkap, misalnya nama@gmail.com.";
    const d = lain.find(x => x.email === em); if (d) return "Email ini sudah dipakai " + d.nama + (d.aktif ? "." : ", yang nonaktif. Aktifkan lagi saja.");
    if (!f.peran) return "Pilih Role dulu."; if (f.peran === "produksi" && !f.semua && !f.bagian.length) return "Pilih bagiannya, atau Semua bagian.";
  }
  if (m === "line") { if (!f.lokasi.trim()) return f.lokasiBaru ? "Nama lokasi baru belum diisi." : "Lokasi wajib dipilih."; if (!bulat(f.operator.trim())) return "Operator diisi angka bulat."; if (!bulat(f.kapasitas.trim())) return "Kapasitas diisi angka bulat."; if (f.email.trim() && !emailSah(f.email.trim())) return "Email kepala line belum lengkap."; if (gantiOrang(K) && !f.sama) return `Jawab dulu: orangnya sama dengan ${K.x.kepala}, atau ganti orang?`; }
  if (m === "klien") {
    if (mirip(K)) return "Jawab dulu: klien yang sama atau bukan?"; const em = f.email.map(x => x.trim().toLowerCase()).filter(Boolean), salah = em.find(x => !emailSah(x)); if (salah) return salah + " belum lengkap sebagai email.";
    const d = lain.find(x => x.email.some(y => em.includes(y))); if (d) return "Email itu sudah dipakai " + d.nama + (d.aktif ? "." : ", yang nonaktif."); if (!bulat(f.batas.trim()) || !bulat(f.hari.trim())) return "Batas piutang dan tempo diisi angka.";
  }
  if (m === "termin" && !(K.x && K.x.order)) {
    const antara = (v, maks) => /^\d+$/.test(v.trim()) && +v > 0 && +v <= maks; if (!f.untuk) return "Pilih dulu untuk order apa termin ini."; if (!f.pemicu) return "Pilih dulu kapan pelunasannya.";
    if (f.pemicu !== "Manual") { if (!antara(f.persen, 100)) return "DP diisi 1 sampai 100 persen."; if (!antara(f.tempoDP, 60)) return "Tenggat DP diisi 1 sampai 60 hari kerja."; if (f.pemicu === "SetelahKirim" && !antara(f.tempo, 180)) return "Tempo pelunasan diisi 1 sampai 180 hari."; }
  }
  if (m === "termin" && !f.teks.trim()) return "Kalimat di proforma wajib diisi.";
  return "";
}
/** Angka dan jam ditulis seperti yang tampil di daftar, supaya "7.30" dan "07:30" atau "6000" dan "6.000" tidak dianggap berubah. */
const rapikan = (K, k, v) => k === "masuk" || K.m === "aturan" && K.x.bentuk === "jam" ? jamRapi(v) || v : K.m === "aturan" && K.x.bentuk === "rp" && v && bulat(v) ? ribu(+v.replace(/\./g, "")) : v;
/** Medan yang benar-benar berubah. Baru = semua yang boleh diisi peran ini. */
function muatanIsi(K) {
  const m = K.m, f = K.f, rata = o => { const b = {}; Object.keys(KOSONG[m]).forEach(k => { b[k] = Array.isArray(o[k]) ? o[k].map(v => v.trim()).filter(Boolean) : o[k].trim(); }); if (m === "staf") { if (o.semua || b.peran !== "produksi") b.bagian = []; if (b.peran !== "produksi" || !(o.semua || b.bagian.includes("Sewing"))) b.line = []; } if (m === "klien" && !b.pph) b.dasar = ""; if (HARGA[m] && uangAngka(b.harga) > 0) b.harga = uang(uangAngka(b.harga)); if (m === "aturan") b.nilai = rapikan(K, "nilai", b.nilai); if (m === "ketentuan") b.masuk = rapikan(K, "masuk", b.masuk); return b; };
  const kini = rata(f), dulu = rata(K.awal), boleh = k => m === "line" ? k !== "email" || hak().emailKepala : m === "klien" ? (["termin", "pph", "dasar", "batas", "hari"].includes(k) ? hak().bayar : hak().kontak) : true, isi = {};
  Object.keys(kini).forEach(k => { if (boleh(k) && (K.x ? JSON.stringify(kini[k]) !== JSON.stringify(dulu[k]) : true)) isi[k] = kini[k]; });
  if (m === "ejaan" && !K.x) isi.bukan = f.bukan === true; if (m === "staf" && K.x && f.semua !== K.awal.semua && kini.peran === "produksi") isi.bagian = kini.bagian;
  return isi;
}
const berubah = K => Object.keys(muatanIsi(K)).length > 0 && (!!K.x || JSON.stringify(K.f) !== JSON.stringify(K.awal));
function dmSimpanHarga(K, yakin) {
  const m = K.m, x = K.x, n = uangAngka(K.f.harga), lanjut = K.lanjut && berikutnya(m, x.id), jauh = x.harga && n > 0 && K.f.satuan === x.satuan && Math.max(n / x.harga, x.harga / n) >= 5;
  if (jauh && !yakin) { K.tanya = { judul: HARGA[m] + "nya benar?", isi: `Dari <b>${e(sebutHarga(m, x.harga, x.satuan))}</b> jadi <b>${e(sebutHarga(m, n, K.f.satuan))}</b>.`, ya: "Ya, benar", lakukan: () => dmSimpanHarga(K, true) }; return; }
  const p = { data: m, id: x.id, isi: muatanIsi(K), dari: x.tanda }; if (kotakCara(K)) { p.cara = K.f.cara; if (p.cara === "baru") p.mulai = K.f.mulai; }
  dmKirimUbah("simpanDataMaster", "simpan", p, () => {
    const sisa = belum(m), z = lanjut && (sisa.find(y => y.id === lanjut.id) || sisa[0]); if (z) { buka(z.id, m); setTimeout(() => { const i = $('#mn-lapis [data-i="harga"]'); if (i) i.focus(); }, 0); }
    kabar(x.nama + " tersimpan." + (x.perlu ? (sisa.length ? ` Tinggal ${sisa.length} lagi.` : " Semuanya sudah terisi.") : ""));
  });
}
/** Semua harga yang diketik di daftar ini, satu kiriman. Ditolak server = tidak satu pun tersimpan; daftarnya dimuat ulang, yang sudah diketik tetap ada. */
function dmSimpanBanyak() {
  const s = S, m = S.macam, nama = "master-banyak", a = terisi(m).slice(0, 100), salah = a.find(x => salahKetik(ketikan(m, x).v)), H = HARGA[m]; if (S.sibuk || !a.length) return;
  if (salah) { S.psnIsi = `${H} ${salah.nama} diisi angka. Ribuan pakai titik, desimal pakai koma.`; setTimeout(() => { const i = $(`[data-h="${CSS.escape(kunciIsi(m, salah))}"]`); if (i) i.focus(); }, 0); return; }
  const kirim = a.map(x => { const z = ketikan(m, x), isi = { harga: uang(uangAngka(z.v)) }; if (m !== "subkon") isi.satuan = z.u; return { id: x.id, dari: x.tanda, isi }; }), muatan = { data: m, banyak: kirim }, kunci = rjdKunciIsian_(nama, muatan); S.sibuk = "banyak"; S.psnIsi = ""; kabar(""); dmGambar();
  dmKirim_("simpanDataMaster", Object.assign({ idPermintaan: kunci }, muatan)).then(d => {
    rjdKunciLepas_(nama); if (s !== S) return; S.sibuk = ""; a.forEach((x, i) => { const z = S.isi[kunciIsi(m, x)]; if (z && uangAngka(z.v) === uangAngka(kirim[i].isi.harga)) delete S.isi[kunciIsi(m, x)]; });
    dmTerimaData(d); const sisa = belum(m).length; kabar(`${a.length} ${H.toLowerCase()} tersimpan. ${sisa ? `Tinggal ${sisa} lagi.` : "Semuanya sudah terisi."}`); dmGambar(); if (!sisa) gulirKe(0);
  }, g => {
    if (!g.jaringan) rjdKunciLepas_(nama); if (s !== S) return; S.sibuk = ""; S.psnIsi = g.jaringan ? g.message + " Tekan lagi; tidak akan tercatat dua kali." : g.message + " Belum ada yang tersimpan, yang sudah diketik masih ada."; dmGambar(); if (!g.jaringan) dmMuat(true);
  });
}
function batalHarga(yakin) {
  const K = S.kartu, x = K.x, m = K.m, H = HARGA[m].toLowerCase(); if (S.sibuk) return;
  if (!yakin) { K.tanya = { judul: `Batalkan ${H} ini?`, isi: `${e(sebutHarga(m, x.harga, x.satuan))} tidak dipakai lagi. ${x.balik ? `Yang berlaku kembali ke <b>${e(sebutHarga(m, x.balik.h, x.balik.u))}</b>.` : `<b>${e(x.nama)}</b> jadi ${sebutBelum(m)}.`}`, ya: "Ya, batalkan", lakukan: () => batalHarga(true) }; return; }
  dmKirimUbah("statusDataMaster", "status", { data: m, id: x.id, aktif: false, dari: x.tanda }, () => kabar(`${HARGA[m]} ${x.nama} dibatalkan.`));
}
function dmSimpanUang(K, yakin) {
  const m = K.m, x = K.x, f = K.f, isi = muatanIsi(K), p = { data: m, id: x ? x.id : "", isi }, ganda = x && x.bentuk === "rp" && x.nilai > 0 ? +String(isi.nilai).replace(/\./g, "") / x.nilai : 1, nama = m === "kalender" ? tg(f.tgl) : m === "aturan" ? x.nama : f.nama.trim();
  const tanya = (judul, kata, ya) => { K.tanya = { judul, isi: kata, ya, lakukan: () => dmSimpanUang(K, true) }; };
  if (!yakin && x && x.n && (isi.akun || isi.tipe)) { tanya("Pindahkan catatannya juga?", `<b>${e(catatan(x))} ${e(x.nama)}</b> ikut pindah dari ${e(sebutAkun(x.akun))} ke <b>${e(sebutAkun(f.akun))}</b> di laporan keuangan, termasuk bulan yang sudah lewat.`, "Ya, pindahkan"); return; }
  if (!yakin && m === "ejaan" && !x && f.bukan) { tanya("Bukan karyawan?", `Gaji <b>${e(nama)}</b> di HCM tidak akan diimpor.`, "Ya, bukan karyawan"); return; }
  if (!yakin && (ganda >= 5 || ganda <= .2)) { tanya("Angkanya benar?", `Dari <b>${e(sebutAturan(x, x.nilai))}</b> jadi <b>Rp ${e(isi.nilai)} ${e(x.satuan)}</b>.`, "Ya, benar"); return; }
  if (yakin) p.yakin = true; if (m === "aturan" || m === "ketentuan") { p.mulai = f.mulai; if (x) p.dari = x.tanda; }
  dmKirimUbah("simpanDataMaster", "simpan", p, d => { if (!x) { S.cari = ""; S.mati = false; } kabar(d.jumlah > 1 ? d.jumlah + " tanggal ditambahkan." : nama + (f.mulai ? ` tersimpan, berlaku mulai periode ${prd(f.mulai)}.` : x ? " tersimpan." : " ditambahkan.")); });
}
function dmSimpan(yakin) {
  const K = S.kartu, m = K.m, f = K.f; if (S.sibuk) return; if (K.x && !berubah(K)) { K.psn = HARGA[m] && !K.x.harga ? HARGA[m] + " belum diisi." : "Belum ada yang diubah."; return; } K.psn = dmPeriksa(K); if (K.psn) return; if (HARGA[m]) { dmSimpanHarga(K); return; } if (UANG[m]) { dmSimpanUang(K); return; }
  const jadiOwner = m === "staf" && f.peran === "full" && (!K.x || K.x.peran !== "full"), id = K.x ? K.x.id : "", nama = f.nama.trim();
  if (jadiOwner && !yakin) { K.tanya = { judul: "Jadikan Owner?", isi: `<b>${e(nama)}</b> akan bisa membuka semuanya, termasuk gaji, laporan pajak, dan daftar staf ini.`, ya: "Ya, jadikan Owner", lakukan: () => dmSimpan(true) }; return; }
  const p = { data: m, id, isi: muatanIsi(K) }; if (jadiOwner) p.yakinOwner = true; if (m === "staf" && f.peran === "produksi" && f.semua) p.semuaBagian = true; if (m === "klien" && !id) p.bukan = f.bukan; if (m === "line" && gantiOrang(K)) p.sama = f.sama === "ya";
  dmKirimUbah("simpanDataMaster", "simpan", p, () => { if (!id) { S.cari = ""; S.mati = false; } kabar(nama + (id ? " tersimpan." : " ditambahkan.")); });
}
function status(yakin) {
  const K = S.kartu, x = K.x, m = K.m; if (S.sibuk) return;
  if (m === "kalender" || m === "ejaan") {   // bukan nonaktif: dibatalkan, hilang dari daftar
    if (!yakin) { K.tanya = { judul: "Batalkan " + x.nama + "?", isi: m === "kalender" ? `${hari(x.tgl)} itu kembali dihitung ${hari(x.tgl) === "Minggu" ? "libur" : "hari kerja"}.` : x.bukan ? "Dihitung karyawan lagi, dan gajinya di HCM ikut diimpor." : `Tidak dibaca sebagai <b>${e(x.baku)}</b> lagi.`, ya: "Ya, batalkan", lakukan: () => status(true) }; return; }
    dmKirimUbah("statusDataMaster", "status", { data: m, id: x.id, aktif: false }, () => kabar(x.nama + " dibatalkan.")); return;
  }
  if (x.aktif && !yakin) { K.tanya = { judul: "Nonaktifkan " + x.nama + "?", isi: { staf: "Langsung tidak bisa masuk lagi di semua perangkatnya. Catatan yang pernah dibuatnya tetap ada.", line: "Tidak muncul lagi saat membagi potongan. Potongan dan setoran lamanya tetap ada.", klien: "Tidak muncul lagi saat membuat order baru. Order, invoice, dan piutangnya tetap ada.", termin: "Tidak bisa dipilihkan lagi ke klien. Order yang sudah memakainya tidak berubah.", rekening: "Tidak bisa dipilih lagi saat mencatat kas. Catatan lamanya tetap ada.", kategori: "Tidak bisa dipilih lagi saat mencatat kas. Catatan lamanya tetap ada." }[m], ya: "Ya, nonaktifkan", lakukan: () => status(true) }; return; }
  dmKirimUbah("statusDataMaster", "status", { data: m, id: x.id, aktif: !x.aktif }, d => kabar(x.nama + (x.aktif ? " dinonaktifkan" + (d.sesiDicabut ? " dan dikeluarkan dari " + d.sesiDicabut + " perangkat." : ".") : " aktif lagi.")));
}
/** bagian = langsung ke isian bagian itu. Harga yang masih kosong juga langsung isiannya: tidak ada yang bisa dibaca. */
function buka(id, m = S.macam, bagian = "") {
  const x = id ? S.data[m].find(y => y.id === id) : null; if (id && !x) { S.kartu = null; dmMuat(true, () => { if (S.data[m] && S.data[m].some(y => y.id === id)) buka(id, m, bagian); }); return; }
  const f = isian(m, x), z = HARGA[m] && x && !x.harga && bolehUbah(m) && ketikan(m, x); if (z && z.v) { f.harga = z.v; f.satuan = z.u || f.satuan; }   // yang sudah diketik di daftarnya terbawa ke kartunya
  const ubah = !x ? "baru" : bagian || (z ? "isi" : ""); kabar(""); S.kartu = { kunci: m + "|" + id + "|" + Date.now(), m, x, f, awal: isian(m, x), ubah, langsung: !!ubah, dibuka: JSON.stringify(f), psn: "", y: 0 };
}

/** Kalimat proformanya mengikuti angka hanya selama belum diubah orang. */
const ikuti = f => { if (f.ikut) f.teks = kalimat(f); };

/* ---------- aksi: data-dm -> yang dikerjakan ---------- */
const AK = {
  muat: () => { dmMuat(); return false; }, macam: (v, t) => { if (!S.macam) S.y = scrollY; S.macam = v; S.seg = t.dataset.s || (belum(v).length ? "belum" : "sudah"); S.cari = S.psnIsi = ""; S.mati = false; gulirKe(0); }, kembali: () => { S.macam = S.cari = S.psnIsi = ""; gulirKe(S.y); },
  seg: v => { S.seg = v; S.psnIsi = ""; }, hapuscari: () => { S.cari = ""; dmEl_("dm-cari").focus(); }, semuacari: v => { S.semuaCari = v; }, simpanbanyak: () => dmSimpanBanyak(), riwayat: () => { S.kartu.rw = !S.kartu.rw; },
  gantisatuan: k => { const [m, ...id] = k.split("|"), x = S.data[m].find(y => y.id === id.join("|")), a = pilihanSatuan(m, x), z = ketikan(m, x); S.isi[k] = { v: z.v, u: a[(a.indexOf(z.u) + 1) % a.length] }; },
  ubah: v => { const K = S.kartu; K.ubah = v; K.y = 0; K.rw = false; if (lebar()) setTimeout(() => { const i = $("#mn-lapis .mn-bd :is(input, select, textarea):not(:disabled)"); if (i) i.focus({ preventScroll: true }); }, 0); },
  batalubah: () => { const K = S.kartu, kembali = () => { delete K.tanya; K.f = JSON.parse(JSON.stringify(K.awal)); K.ubah = K.psn = ""; K.y = 0; }; if (berubah(K)) K.tanya = { judul: "Buang perubahannya?", isi: "Yang sudah Anda isi di bagian ini akan hilang.", ya: "Ya, buang", lakukan: kembali }; else kembali(); }, mati: () => { S.mati = !S.mati; },
  buka: (v, t) => buka(v, t.dataset.m || S.macam, t.dataset.u), tambah: () => buka(""), simpan: () => { S.kartu.lanjut = false; dmSimpan(); }, simpanlanjut: () => { S.kartu.lanjut = true; dmSimpan(); }, status: () => status(), batalharga: () => batalHarga(), bataltanya: () => { delete S.kartu.tanya; }, yatanya: () => { const t = S.kartu.tanya; if (!t.kirim) t.lakukan(); },
  tutup: () => { const K = S.kartu; if (S.sibuk) return false; if (K.tanya) { delete K.tanya; return; } if (K.ubah && berubah(K) && JSON.stringify(K.f) !== K.dibuka) K.tanya = { judul: "Tutup tanpa menyimpan?", isi: "Yang sudah Anda isi akan hilang.", ya: "Ya, tutup", lakukan: () => { S.kartu = null; } }; else S.kartu = null; },
  luar: (v, t, ev) => { if (ev.target !== t || turun !== t) return false; return AK.tutup(); },   // menyeret pilihan teks keluar dari kartu bukan menutup kartunya
  satuan: v => { S.kartu.f.satuan = v; }, cara: v => { S.kartu.f.cara = v; }, untuk: v => { S.kartu.f.untuk = v; ikuti(S.kartu.f); }, pemicu: v => { S.kartu.f.pemicu = v; ikuti(S.kartu.f); },
  peran: v => { S.kartu.f.peran = v; }, jenis: v => { S.kartu.f.jenis = v; }, sama: v => { S.kartu.f.sama = v; }, bukan: v => { const K = S.kartu; if (K.m === "ejaan") K.f.bukan = v === "ya"; else K.f.bukan.push(v); },
  muatuang: () => dmMuatUang(), grade: v => { S.kartu.f.grade = v; }, arah: v => { const f = S.kartu.f; f.arah = v; if (!S.data.tipe.some(t => t[0] === f.tipe && t[v === "Keluar" ? 2 : 3])) f.tipe = f.akun = ""; },
  tipe: v => { const f = S.kartu.f; f.tipe = v; if (!S.data.akunBuku.some(a => a[0] === f.akun && a[2] === v)) f.akun = ""; },
  emailtambah: () => { S.kartu.f.email.push(""); setTimeout(() => { const a = document.querySelectorAll(".dm-email input"); if (a.length) a[a.length - 1].focus(); }, 0); }, emailhapus: v => { const a = S.kartu.f.email; a.splice(+v, 1); if (!a.length) a.push(""); },
  cip: (v, b) => { const f = S.kartu.f, k = b.dataset.k; if (!v) { if (k === "bagian") { f.semua = !f.semua; f.bagian = []; } else f.line = []; return; } if (k === "bagian") f.semua = false; const i = f[k].indexOf(v); if (i < 0) f[k].push(v); else f[k].splice(i, 1); }
};

/* ---------- pendengar ---------- */
const diSini = t => !!(t && t.closest && t.closest(".mn-app"));
document.addEventListener("pointerdown", ev => { turun = ev.target; }, true);
document.addEventListener("click", ev => {
  if (!diSini(ev.target)) return; const t = ev.target.closest("[data-dm]"); if (!t || t.disabled || S.sibuk && t.dataset.dm !== "muat") return;
  if (S.kartu && t.dataset.dm !== "luar") S.kartu.psn = ""; if (AK[t.dataset.dm](t.dataset.v, t, ev) === false) return;
  const sel = `${S.kartu ? "#mn-lapis" : "#mn-app"} ${t.tagName === "TR" ? ".dm-nm" : ""}[data-dm="${t.dataset.dm}"][data-v="${CSS.escape(t.dataset.v || "")}"]${t.dataset.k ? `[data-k="${t.dataset.k}"]` : ""}`, kunci = S.kartu && S.kartu.kunci; dmGambar();
  if (!document.contains(t) && kunci === (S.kartu && S.kartu.kunci) && !(S.kartu && S.kartu.tanya)) { const z = $(sel); if (z) z.focus({ preventScroll: true }); }
});
document.addEventListener("input", ev => {
  const t = ev.target; if (!diSini(t)) return; if (t.id === "dm-cari") { S.cari = t.value; S.semuaCari = ""; dmGambar(); return; }
  if (t.dataset.h) { const k = t.dataset.h, p = k.indexOf("|"), m = k.slice(0, p), x = S.data[m].find(y => y.id === k.slice(p + 1)); S.isi[k] = { v: t.value, u: ketikan(m, x).u }; S.psnIsi = ""; const w = t.closest(".dm-rp").classList; w.toggle("dm-ada", !!t.value); w.remove("dm-slh"); dmPasangIsi(dmEl_("dm-bar"), bar()); dmSamakan(); return; }
  const i = t.dataset.i, K = S.kartu; if (!i || !K || t.tagName === "SELECT") return; const p = i.split("."); if (p.length > 1) K.f[p[0]][+p[1]] = t.value; else K.f[i] = t.value;
  if (K.psn) { K.psn = ""; const z = $("#mn-lapis .mn-psn"); if (z) z.remove(); } if (i === "nama" && K.m === "klien" && !K.x) dmPasangIsi(dmEl_("dm-mirip"), kotakMirip(K));
  if (K.m === "line") { if (i === "kepala") dmPasangIsi(dmEl_("dm-sama"), kotakSama(K)); if (i === "lokasi") dmPasangIsi(dmEl_("dm-pindah"), ketPindah(K) || LOKASI_BARU); }
  if (i === "harga") dmPasangIsi(dmEl_("dm-cara"), kotakCara(K)); if (i === "teks") K.f.ikut = !t.value.trim(); else if (K.m === "termin") { ikuti(K.f); const z = $('#mn-lapis [data-i="teks"]'); if (z && z.value !== K.f.teks) z.value = K.f.teks; }
});
document.addEventListener("change", ev => {
  const t = ev.target, K = S.kartu; if (!diSini(t)) return;
  if (t.dataset.h) { const z = S.isi[t.dataset.h]; if (!z) return; if (uangAngka(z.v) > 0) z.v = t.value = uang(uangAngka(z.v)); t.closest(".dm-rp").classList.toggle("dm-slh", salahKetik(z.v)); dmSamakan(); return; }   // baris simpannya tidak disentuh di sini: mengganti tombolnya tepat sebelum ditekan menghilangkan tekanannya
  if (!K || !t.dataset.i) return; const i = t.dataset.i, f = K.f;
  if (t.tagName !== "SELECT") { if (i === "tgl") { const z = $('#mn-lapis [data-i="sampai"]'); if (z) z.min = t.value; } if (i === "nilai" || i === "masuk") f[i] = t.value = rapikan(K, i, t.value.trim()); if (i === "harga" && uangAngka(t.value) > 0) f[i] = t.value = uang(uangAngka(t.value)); if ((i === "batas" || i === "kapasitas") && /^[\d.]+$/.test(t.value.trim())) { f[i] = t.value = ribu(String(+t.value.replace(/\./g, "")) === "0" ? "" : +t.value.replace(/\./g, "")); } return; }
  K.psn = ""; if (i === "lokasi") { f.lokasiBaru = t.value === "+"; f.lokasi = f.lokasiBaru ? "" : t.value; } else f[i] = t.value; dmGambar(); if (i === "lokasi" && f.lokasiBaru) { const z = $('#mn-lapis input[data-i="lokasi"]'); if (z) z.focus(); }
});
document.addEventListener("keydown", ev => {
  if (ev.key === "Escape" && S.kartu && !(window.RJD_CARI && window.RJD_CARI.buka)) { if (AK.tutup() !== false) dmGambar(); return; }
  if (ev.key === "Escape" && S.cari && ev.target.id === "dm-cari") { ev.preventDefault(); AK.hapuscari(); dmGambar(); return; }
  if (ev.key === "Enter" && !ev.isComposing && ev.target.dataset && ev.target.dataset.h) { ev.preventDefault(); const a = [...document.querySelectorAll("#dm-isi [data-h]")], z = a[a.indexOf(ev.target) + 1]; if (z) z.focus(); else ev.target.blur(); return; }
  if (ev.key !== "Enter" || ev.isComposing || !S.kartu || S.kartu.tanya || ev.target.tagName !== "INPUT" || !diSini(ev.target)) return; const x = $('#mn-lapis [data-dm="simpanlanjut"]') || $('#mn-lapis [data-dm="simpan"]'); if (x) { ev.preventDefault(); x.click(); }
});
addEventListener("popstate", () => { if (!jejak) return; jejak = false; if (S.kartu) { if (S.sibuk) { dmGambar(); return; } AK.tutup(); dmGambar(); } else if (S.cari) { S.cari = ""; dmGambar(); } else if (S.macam) { AK.kembali(); dmGambar(); } else history.back(); });
let lb = lebar(); addEventListener("resize", () => { if (lebar() !== lb) { lb = lebar(); if (S.data) dmGambar(); } });
addEventListener("beforeunload", ev => { if (S.data && Object.keys(HARGA).some(m => S.data[m] && terisi(m).length)) ev.preventDefault(); });   // harga yang sudah diketik tapi belum disimpan
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.data && DM_ID_TOKEN && Date.now() - S.waktu > 180000 && !S.kartu && !S.sibuk) dmMuat(true); });
const layarHp = window.visualViewport, ukur = () => { const w = dmEl_("mn-lapis"); if (w) { w.style.setProperty("--mn-t", Math.round(layarHp.height) + "px"); w.style.setProperty("--mn-y", Math.round(layarHp.offsetTop) + "px"); } }; if (layarHp) { layarHp.addEventListener("resize", ukur); layarHp.addEventListener("scroll", ukur); }

window.dmBuka_ = () => { if (layarHp) ukur(); if (!S.data) dmMuat(); else dmGambar(); };
/** Keluar: data orang sebelumnya tidak boleh tertinggal di layar maupun di ingatan halaman. */
window.dmKosongkan_ = () => { S = AWAL(); kabar(""); dmGambarKartu(); dmPasangIsi(dmEl_("dm-bar"), ""); dmEl_("mn-app").innerHTML = ""; dmEl_("mn-app").__dm = ""; };
})();

(function () {
  const mulai = function () { dmPasangKerangka_(); DM_ID_TOKEN = dmBacaSesi_(); if (DM_ID_TOKEN) dmMulai(); else dmTampilLogin_(""); };
  if (typeof rjdSaatDomSiap_ === "function") rjdSaatDomSiap_(mulai); else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mulai); else mulai();
})();
