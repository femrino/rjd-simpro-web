/**
 * simpro-master.js -- halaman /p/master.html: Data Master, yaitu staf, line, dan klien (17 Des 2026, opsi A pilihan Femri).
 * Butuh gs >= @530 (data-master.js: getDataMaster, simpanDataMaster, statusDataMaster).
 *
 * Owner: semuanya. Admin: line dan klien, tanpa email kepala line dan tanpa mengubah pembayaran klien. Finance: pembayaran klien.
 * Haknya dijawab server (S.data.hak) dan ditegakkan di sana; yang bukan haknya tidak dikirim sama sekali. Di sini tombolnya saja yang tidak digambar.
 *
 * Server menjawab setiap tulisan dengan isi sheet terkini, jadi sesudah menyimpan yang tergambar bukan tebakan layar. Yang dikirim hanya medan yang diubah,
 * supaya dua orang yang mengubah bagian berbeda dari klien yang sama tidak saling menimpa. Kunci kiriman terikat isian (rjdKunciIsian_).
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
    ["/p/pengiriman.html", "Pengiriman"], ["/p/mesin.html", "Mesin"], ["/p/invoice.html", "Invoice"], ["/p/kas.html", "Buku Kas"], ["/p/laporan-omset.html", "Laporan SPT"], ["/p/master.html", "Data Master", true], ["/p/sop.html", "SOP Produksi"],
    ["/p/upah.html", "Upah Borongan"], ["/p/kalkulator-harga.html", "Kalkulator Harga"], ["/p/order.html", "Form Order"], ["/p/tracking.html", "Portal Klien"], ["https://www.rjdapparel.id/", "Profil"]];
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
  [["mn-lapis", ""], ["mn-pesan", "status"]].forEach(function (x) { const k = document.createElement("div"); k.id = x[0]; k.className = "mn-app"; if (x[1]) k.setAttribute("role", x[1]); document.body.appendChild(k); });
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
const MACAM = {
  staf: { judul: "Staf", satuan: "staf", ket: "Siapa boleh masuk dan bagiannya", tambah: "Tambah staf" },
  line: { judul: "Line", satuan: "line", ket: "Tempat jahit RJD dan subkon", tambah: "Tambah line" },
  klien: { judul: "Klien", satuan: "klien", ket: "Kontak, termin, dan batas piutang", tambah: "Tambah klien" }
};
const PERAN = [["full", "Owner", "Semua halaman, termasuk gaji dan laporan pajak"], ["admin", "Admin", "Order, klien, produksi, dan invoice. Tanpa gaji"],
  ["finance", "Finance", "Invoice, kas, gaji, dan laporan pajak"], ["produksi", "Staf produksi", "Halaman produksi saja, sesuai bagiannya"]];

/* ---------- keadaan ---------- */
/* kartu = { m, x: data yang dibuka atau null, f: isian, awal: isian semula, psn, tanya: { judul, isi, ya, lakukan }, mirip: jawaban server } */
const AWAL = () => ({ data: null, galat: "", macam: "", hp: false, cari: "", mati: false, kartu: null, sibuk: "", waktu: 0, urut: 0, y: 0 });
let S = AWAL(), jejak = false, terkunci = false, turun = null, jam = 0;

/* ---------- data ---------- */
const punya = () => ["staf", "line", "klien"].filter(m => S.data[m]), hak = () => S.data.hak, bolehTambah = m => m === "klien" ? hak().tambahKlien : hak()[m], bolehUbah = m => m === "klien" ? hak().kontak || hak().bayar : hak()[m];
const namaTermin = k => (S.data.termin.find(t => t[0] === k) || ["", k])[1], namaPeran = x => (PERAN.find(p => p[0] === x.peran) || ["", "Role tidak dikenal"])[1], namaLine = id => ((S.data.line || []).find(l => l.id === id) || { nama: id }).nama;
const rapi = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), ribu = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "."), koma = n => String(n).replace(".", ",");
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"], tg = v => { const c = /^(\d{4})-(\d\d)-(\d\d)/.exec(v); return c ? `${+c[3]} ${BULAN[c[2] - 1]}${c[1] === S.data.hariIni.slice(0, 4) ? "" : " " + c[1].slice(2)}` : v; };
const teksCari = { staf: x => [x.nama, x.email, namaPeran(x), x.bagian.join(" "), x.line.map(namaLine).join(" ")], line: x => [x.nama, x.lokasi, x.kepala, x.jenis === "RJD" ? "milik rjd" : "subkon"], klien: x => [x.nama, x.id, x.kontak, x.telepon, x.email.join(" "), x.alamat, namaTermin(x.termin)] };
function dmTerimaData(d) {
  const b = {}; ["hariIni", "peran", "hak", "hariBawaan", "termin", "bagian", "lokasi", "staf", "line", "klien"].forEach(k => { b[k] = d[k]; }); b.klien = (b.klien || []).slice().sort((x, y) => x.nama.localeCompare(y.nama, "id"));
  S.data = b; S.galat = ""; S.waktu = Date.now(); S.urut++; if (!b[S.macam]) { S.macam = punya()[0]; S.hp = false; }
}

/* ---------- daftar ---------- */
const bagianTeks = x => x.peran === "produksi" ? x.bagian.join(", ") || "Semua bagian" : "";
/* laptop: tabel berkolom; HP: baris dua tingkat (baris) */
const KOLOM = {
  staf: [["Nama", 26, x => e(x.nama)], ["Email", 32, x => e(x.email)], ["Bagian", 24, x => e(bagianTeks(x)) || '<span class="mn-lun">Semua</span>'], ["Line", 18, x => e(x.line.map(namaLine).join(", "))]],
  line: [["Nama", 26, x => e(x.nama)], ["Lokasi", 20, x => e(x.lokasi)], ["Kepala line", 24, x => e(x.kepala) || '<span class="mn-lun">Belum diisi</span>'], ["Operator", 13, x => e(x.operator), 1], ["Pcs per hari", 17, x => x.kapasitas ? ribu(x.kapasitas) : '<span class="mn-kun">Belum diisi</span>', 1]],
  klien: [["Nama", 28, x => e(x.nama)], ["Kontak", 17, x => e(x.kontak)], ["Telepon", 18, x => e(x.telepon)], ["Termin", 37, x => (x.termin ? e(namaTermin(x.termin)) : '<span class="mn-kun">Belum diisi</span>') + (x.email.length ? "" : '<small class="mn-kun">Belum ada email untuk portal</small>')]]
};
function baris(x, m, awal) {
  let kanan = "", bawah = "", sisi = "";
  if (m === "staf") { bawah = x.email; kanan = e(bagianTeks(x)); sisi = e(x.line.map(namaLine).join(", ")); }
  if (m === "line") { bawah = x.lokasi + (x.kepala ? ", " + x.kepala : ""); kanan = x.kapasitas ? ribu(x.kapasitas) + " <small>pcs/hari</small>" : '<span class="mn-kun">Kapasitas belum diisi</span>'; sisi = x.operator ? x.operator + " operator" : ""; }
  if (m === "klien") { bawah = x.kontak; kanan = x.termin && !x.email.length ? '<span class="mn-kun">Belum ada email</span>' : ""; sisi = x.termin ? e(namaTermin(x.termin)) : '<span class="mn-kun">Termin belum diisi</span>'; }
  return `<button type="button" class="mn-r${awal ? " mn-awal" : ""}" ${kanan ? "" : 'data-p="1" '}data-dm="buka" data-v="${e(x.id)}"><span class="mn-n">${e(x.nama)}</span><span class="mn-p dm-p">${kanan}</span>${ik("kanan", 16)}<span class="mn-k">${e(bawah)}</span><span class="mn-s">${sisi}</span></button>`;
}
const tr = (x, m) => `<tr data-dm="buka" data-v="${e(x.id)}">${KOLOM[m].map((k, i) => `<td${k[3] ? ' class="dm-ang"' : ""}>${i ? k[2](x) : `<button type="button" class="dm-nm" data-dm="buka" data-v="${e(x.id)}">${k[2](x)}</button>`}</td>`).join("")}</tr>`;
const tabel = (m, kel) => `<table class="dm-tb"><colgroup>${KOLOM[m].map(k => `<col style="width:${k[1]}%">`).join("")}</colgroup><thead><tr>${KOLOM[m].map(k => `<th${k[3] ? ' class="dm-ang"' : ""}>${k[0]}</th>`).join("")}</tr></thead>${kel.map(k => `<tbody${k[2] ? ' class="dm-mati"' : ""}>${k[0] ? `<tr class="mn-gt"><td colspan="${KOLOM[m].length}"><b>${k[0]}</b> <span class="mn-lun">${k[1].length}</span></td></tr>` : ""}${k[1].map(x => tr(x, m)).join("")}</tbody>`).join("")}</table>`;
const kelompok = (m, isi) => (m === "staf" ? PERAN.map(p => [p[1], isi.filter(x => x.peran === p[0])]).concat([["Role tidak dikenal, belum bisa masuk", isi.filter(x => !x.peran)]]) : m === "line" ? [["Milik RJD", isi.filter(x => x.jenis === "RJD")], ["Subkon", isi.filter(x => x.jenis !== "RJD")]] : [["", isi]]).filter(k => k[1].length);
function isiDaftar() {
  const m = S.macam, M = MACAM[m], q = rapi(S.cari).split(" ").filter(Boolean), cocok = x => { const t = rapi(teksCari[m](x).join(" ")); return q.every(k => t.includes(k)); }, hidup = S.data[m].filter(x => x.aktif && cocok(x)), mati = S.data[m].filter(x => !x.aktif && cocok(x));
  const kel = kelompok(m, hidup); if (lebar() && S.mati && mati.length) kel.push(["Nonaktif", mati, 1]);
  const isi = lebar() ? (kel.length ? tabel(m, kel) : "") : kel.map(k => `<div class="mn-gr">${k[0] ? `<div class="mn-g"><b>${k[0]}</b><span>${k[1].length}</span></div>` : ""}${k[1].map((x, i) => baris(x, m, !i && !k[0])).join("")}</div>`).join("");
  return (isi || `<div class="mn-ksg"><b>${q.length ? "Tidak ada yang cocok" : "Belum ada " + M.satuan}</b>${q.length ? (mati.length ? "Yang cocok sudah nonaktif." : "Coba kata lain.") : ""}</div>`) +
    (mati.length ? `<button type="button" class="mn-lagi" data-dm="mati">${S.mati ? "Sembunyikan" : "Lihat"} ${mati.length} yang nonaktif</button>${S.mati && !lebar() ? `<div class="mn-gr dm-mati">${mati.map(x => baris(x, m)).join("")}</div>` : ""}` : "");
}
const jumlah = m => S.data[m].filter(x => x.aktif).length;
const daftar = () => { const m = S.macam, M = MACAM[m]; return `<div class="mn-kartu"><div class="mn-kj dm-kj"><div><h2>${M.judul}</h2><span>${jumlah(m)} ${M.satuan}</span></div>${bolehTambah(m) ? `<button type="button" class="mn-btn mn-ut" data-dm="tambah">${ik("tambah", 15, 2.2)}${M.tambah}</button>` : ""}</div>
<div class="dm-cari"><div class="mn-cari">${ik("cari", 16)}<input type="search" id="dm-cari" placeholder="Cari ${M.satuan}" aria-label="Cari ${M.satuan}" autocomplete="off"></div></div><div id="dm-isi"></div></div>`; };
const pemilih = () => `<div class="mn-kartu"><div class="mn-g"><b>Data</b></div>${punya().map(m => `<button type="button" class="mn-r dm-m" data-dm="macam" data-v="${m}" aria-pressed="${lebar() && m === S.macam}"><span class="mn-n">${MACAM[m].judul}</span><span class="mn-p">${jumlah(m)}</span>${ik("kanan", 16)}<span class="mn-k">${MACAM[m].ket}</span><span class="mn-s"></span></button>`).join("")}<p class="dm-nanti"><b>Menyusul di sini</b>Tarif subkon, harga aksesoris, harga kain, termin, lalu gaji dan kas.</p></div>`;

/* ---------- isian ---------- */
const fl = (nama, isi, ket) => `<label class="mn-fl"><span>${nama}</span>${isi}${ket ? `<small>${ket}</small>` : ""}</label>`, inp = (k, v, x) => `<input data-i="${k}" value="${e(v)}" autocomplete="off" ${x || ""}>`;
const pilihan = (k, v, opsi) => `<select data-i="${k}">${opsi.map(o => `<option value="${e(o[0])}"${o[0] === v ? " selected" : ""}>${e(o[1])}</option>`).join("")}</select>`;
const cip = (k, v, nama, nyala) => `<button type="button" class="dm-cip" data-dm="cip" data-k="${k}" data-v="${e(v)}" aria-pressed="${!!nyala}">${e(nama)}</button>`;
const baca = a => `<dl class="mn-dl dm-dl">${a.map(p => `<div><dt>${p[0]}</dt><dd>${p[1] ? e(p[1]) : '<span class="mn-lun">Belum diisi</span>'}</dd></div>`).join("")}</dl>`;
const KOSONG = { staf: { nama: "", email: "", peran: "", bagian: [], line: [] }, line: { nama: "", lokasi: "", jenis: "RJD", kepala: "", operator: "", kapasitas: "", email: "" }, klien: { nama: "", kontak: "", telepon: "", alamat: "", email: [], termin: "", pph: "", dasar: "", batas: "", hari: "" } };
function isian(m, x) {
  const f = {}, d = x || KOSONG[m]; Object.keys(KOSONG[m]).forEach(k => { const v = d[k]; f[k] = Array.isArray(v) ? v.slice() : k === "pph" ? koma(v) : k === "batas" || k === "kapasitas" ? (v ? ribu(v) : "") : String(v === undefined ? "" : v); });
  if (m === "staf") f.semua = !!x && x.peran === "produksi" && !x.bagian.length; if (m === "line") f.lokasiBaru = false; if (m === "klien") { f.bukan = []; if (!f.email.length) f.email.push(""); } return f;
}
function formStaf(f, K) {
  const saya = !!(K.x && K.x.saya), sewing = f.peran === "produksi" && (f.semua || f.bagian.includes("Sewing")), line = S.data.line.filter(l => l.aktif && l.jenis === "RJD" || f.line.includes(l.id)), asing = f.line.filter(id => !line.some(l => l.id === id));
  return fl("Nama", inp("nama", f.nama)) + fl("Email Google", inp("email", f.email, 'type="email" inputmode="email" placeholder="nama@gmail.com"' + (saya ? " disabled" : "")), saya ? "" : "Dipakai untuk masuk ke SIMPRO.") +
    `<div><span class="mn-lbl">Role</span><div class="mn-plh">${PERAN.map(p => `<button type="button" class="dm-peran" data-dm="peran" data-v="${p[0]}" aria-pressed="${f.peran === p[0]}"${saya ? " disabled" : ""}><b>${p[1]}</b><small>${p[2]}</small></button>`).join("")}</div></div>` +
    (saya ? '<p class="mn-ktr">Email, role, dan status akun Anda sendiri terkunci, supaya tidak terkunci di luar.</p>' : "") +
    (f.peran === "produksi" ? `<div><span class="mn-lbl">Bagian</span><div class="dm-cips">${cip("bagian", "", "Semua bagian", f.semua)}${S.data.bagian.concat(f.bagian.filter(b => !S.data.bagian.includes(b))).map(b => cip("bagian", b, b, f.bagian.includes(b))).join("")}</div></div>` : "") +
    (sewing ? `<div><span class="mn-lbl">Line yang dipegang</span><div class="dm-cips">${cip("line", "", "Semua line", !f.line.length)}${line.map(l => cip("line", l.id, l.nama, f.line.includes(l.id))).join("")}${asing.map(id => cip("line", id, id, true)).join("")}</div></div>` : "");
}
function formLine(f) {
  const lok = S.data.lokasi.includes(f.lokasi) || !f.lokasi || f.lokasiBaru ? S.data.lokasi : S.data.lokasi.concat(f.lokasi);
  return fl("Nama line", inp("nama", f.nama)) + `<div><span class="mn-lbl">Jenis</span><div class="mn-plh dm-dua">${[["RJD", "Milik RJD"], ["Subkon", "Subkon"]].map(j => `<button type="button" data-dm="jenis" data-v="${j[0]}" aria-pressed="${f.jenis === j[0]}">${j[1]}</button>`).join("")}</div></div>` +
    fl("Lokasi", pilihan("lokasi", f.lokasiBaru ? "+" : f.lokasi, [["", "Pilih lokasi"]].concat(lok.map(x => [x, x]), [["+", "Lokasi baru"]])), f.lokasiBaru ? "" : "Diambil dari laporan harian, supaya hasil jahitnya tersambung.") +
    (f.lokasiBaru ? fl("Nama lokasi baru", inp("lokasi", f.lokasi), "Tulis persis seperti yang nanti dipakai di laporan harian.") : "") +
    fl("Kepala line", inp("kepala", f.kepala)) + `<div class="mn-dua">${fl("Operator", inp("operator", f.operator, 'inputmode="numeric"'))}${fl("Kapasitas, pcs per hari", inp("kapasitas", f.kapasitas, 'inputmode="numeric"'))}</div>` +
    (hak().emailKepala ? fl("Email kepala line", inp("email", f.email, 'type="email" inputmode="email" placeholder="kosongkan kalau tidak perlu"'), "Orang ini bisa melihat upah semua operator di lokasi ini.") : "");
}
/** Klien yang namanya mirip dan belum dijawab "bukan". mirip dari server dipakai kalau daftarnya di sini sudah ketinggalan. */
const mirip = K => { const f = K.f; return K.x || !f.nama.trim() ? null : S.data.klien.find(k => !f.bukan.includes(k.id) && (dmNamaMirip_(f.nama, k.nama) || dmNamaMirip_(f.nama, k.id))) || (K.mirip && !f.bukan.includes(K.mirip.id) ? K.mirip : null); };
const kotakMirip = K => { const s = mirip(K); return s ? `<div class="dm-awas"><p><b>Sudah ada ${e(s.nama)}</b>${s.aktif ? "" : ", yang nonaktif"}${s.kontak ? ", kontaknya " + e(s.kontak) : ""}. Klien yang sama?</p><div><button type="button" class="mn-btn mn-kc" data-dm="buka" data-v="${e(s.id)}">Ya, buka</button><button type="button" class="mn-btn mn-kc" data-dm="bukan" data-v="${e(s.id)}">Bukan, ini klien baru</button></div></div>` : ""; };
function formKlien(f, K) {
  const pph = [["", "Tidak dipotong"], ["0,5", "0,5%"], ["2", "2%"]]; if (f.pph && !pph.some(p => p[0] === f.pph)) pph.push([f.pph, f.pph + "%"]); const ter = S.data.termin.slice(); if (f.termin && !ter.some(t => t[0] === f.termin)) ter.push([f.termin, f.termin + ", sudah tidak dipakai"]);
  const kontak = hak().kontak ? fl("Nama klien", inp("nama", f.nama)) + `<div id="dm-mirip">${kotakMirip(K)}</div><div class="mn-dua">${fl("Kontak", inp("kontak", f.kontak))}${fl("Telepon", inp("telepon", f.telepon, 'inputmode="tel"'))}</div>` + fl("Alamat", inp("alamat", f.alamat)) +
    `<div><span class="mn-lbl">Email yang bisa masuk Portal Klien</span><div class="dm-email">${f.email.map((x, i) => `<div><input data-i="email.${i}" value="${e(x)}" type="email" inputmode="email" autocomplete="off" aria-label="Email ${i + 1}" placeholder="nama@gmail.com"><button type="button" data-dm="emailhapus" data-v="${i}" aria-label="Hapus email ${i + 1}">${ik("tutup")}</button></div>`).join("")}${f.email.length < 3 ? `<button type="button" class="mn-btn mn-kc" data-dm="emailtambah">${ik("tambah", 15, 2.2)}Tambah email</button>` : ""}</div></div>`
    : baca([["Kontak", f.kontak], ["Telepon", f.telepon], ["Email portal", f.email.filter(Boolean).join(", ")], ["Alamat", f.alamat]]);
  const bayar = hak().bayar ? fl("Termin", pilihan("termin", f.termin, [["", "Pilih termin"]].concat(ter)), "Terisi sendiri saat order baru dibuat.") + `<div class="mn-dua">${fl("PPh dipotong", pilihan("pph", f.pph, pph))}${f.pph ? fl("Dihitung dari", pilihan("dasar", f.dasar || "total", [["total", "Total tagihan"], ["subtotal", "Subtotal"]])) : "<div></div>"}</div>` +
    `<div class="mn-dua">${fl("Batas piutang, Rp", inp("batas", f.batas, 'inputmode="numeric" placeholder="tanpa batas"'))}${fl("Tempo paling lama, hari", inp("hari", f.hari, `inputmode="numeric" placeholder="${S.data.hariBawaan}"`))}</div>`
    : baca([["Termin", f.termin && namaTermin(f.termin)], ["PPh dipotong", f.pph ? f.pph + "% dari " + (f.dasar === "subtotal" ? "subtotal" : "total tagihan") : "Tidak dipotong"], ["Batas piutang", f.batas ? "Rp " + f.batas : "Tanpa batas"], ["Tempo paling lama", (f.hari || S.data.hariBawaan) + " hari"]]);
  return `<div class="dm-bg"><h3>Kontak</h3>${hak().kontak ? "" : '<p class="mn-ktr">Diubah oleh owner atau admin.</p>'}${kontak}</div><div class="dm-bg"><h3>Pembayaran</h3>${hak().bayar ? "" : '<p class="mn-ktr">Diubah oleh owner atau finance.</p>'}${bayar}</div>`;
}
const riwayat = x => !x || !x.rw.length ? "" : `<div class="dm-rw"><b>Riwayat</b>${x.rw.map(r => `<p><span>${e(tg(r.w))}</span><span>${e(r.k === "Diubah" || r.k === "Email kepala line" ? r.r : r.k)} oleh ${e(r.o)}${r.k === "Ditambahkan" && r.r ? ". " + e(r.r) : ""}</span></p>`).join("")}</div>`;
function kartuHtml() {
  const K = S.kartu, m = K.m, M = MACAM[m], x = K.x;
  if (K.tanya) return `<div class="mn-ov" data-dm="luar"><div class="mn-md dm-tanya" role="alertdialog" aria-modal="true" aria-label="${e(K.tanya.judul)}"><header><div><h2>${e(K.tanya.judul)}</h2></div></header><div class="mn-bd"><p>${K.tanya.isi}</p></div><div class="mn-kaki"><button type="button" class="mn-btn mn-ttp" data-dm="bataltanya"${S.sibuk ? " disabled" : ""}>Tidak jadi</button><button type="button" class="mn-btn mn-ut" data-dm="yatanya"${S.sibuk ? " disabled" : ""}>${S.sibuk ? "Menyimpan..." : K.tanya.ya}</button></div></div></div>`;
  const sub = x ? (m === "klien" ? "ID " + x.id + ", tidak bisa diganti" + (x.aktif ? "" : ". Nonaktif") : x.aktif ? (m === "staf" ? namaPeran(x) : x.lokasi) : "Nonaktif") : { klien: "Setelah disimpan langsung bisa dipilih di order", staf: "Bisa langsung masuk setelah disimpan", line: "Langsung muncul saat membagi potongan" }[m];
  return `<div class="mn-ov" data-dm="luar"><div class="mn-md mn-frm dm-frm" role="dialog" aria-modal="true" aria-label="${e(x ? x.nama : M.tambah)}"><header><div><h2>${e(x ? x.nama : M.tambah)}</h2><p>${e(sub)}</p></div><button type="button" class="mn-ttp" data-dm="tutup" aria-label="Tutup">${ik("tutup", 20, 1.8)}</button></header>
<div class="mn-bd">${{ staf: formStaf, line: formLine, klien: formKlien }[m](K.f, K)}${riwayat(x)}${x && !x.saya && bolehTambah(m) ? `<button type="button" class="mn-tt dm-mt" data-dm="status"${S.sibuk ? " disabled" : ""}>${x.aktif ? "Nonaktifkan " + M.satuan + " ini" : "Aktifkan lagi"}</button>` : ""}</div>
${K.psn ? `<p class="mn-psn" role="alert">${e(K.psn)}</p>` : ""}${bolehUbah(m) ? `<div class="mn-kaki"><button type="button" class="mn-btn mn-ut" data-dm="simpan"${S.sibuk ? " disabled" : ""}>${S.sibuk === "simpan" ? "Menyimpan..." : "Simpan"}</button></div>` : ""}</div></div>`;
}

/* ---------- menggambar ---------- */
/** Hanya kalau isinya berubah: menggambar ulang yang sama menutup papan ketik. */
function dmPasangIsi(el, html) { if (el && el.__dm !== html) { el.innerHTML = html; el.__dm = html; } }
function dmGambarLayar() {
  const w = dmEl_("mn-app"), l = lebar();
  if (!S.data) { dmPasangIsi(w, S.galat ? `<div class="mn-kartu mn-ksg"><b>Data master belum bisa dimuat</b>${e(S.galat)}<div><button type="button" class="mn-btn mn-ut" data-dm="muat">Coba lagi</button></div></div>` : '<div class="mn-kartu mn-ksg" role="status">Memuat data master...</div>'); return; }
  const judul = '<div class="mn-jdl"><div><h1>Data Master</h1><p class="mn-lun">Data acuan yang dipakai semua halaman</p></div></div>';
  dmPasangIsi(w, l ? judul + `<div class="mn-dk dm-dk">${pemilih()}${daftar()}</div>` : S.hp ? `<button type="button" class="mn-bal" data-dm="kembali">${ik("kiri", 16, 2.2)}Data Master</button>${daftar()}` : judul + pemilih());
  const c = dmEl_("dm-cari"); if (c && c.value !== S.cari) c.value = S.cari; if (dmEl_("dm-isi")) dmPasangIsi(dmEl_("dm-isi"), isiDaftar());
}
function dmGambarKartu() {
  const w = dmEl_("mn-lapis"), K = S.kartu, kunci = K ? K.kunci + (K.tanya ? "?" : "") : "", sama = w.dataset.k === kunci, g = w.querySelector(".mn-bd"); if (g && K && w.dataset.k === K.kunci) K.y = g.scrollTop;
  dmPasangIsi(w, K && S.data ? kartuHtml() : ""); w.dataset.k = kunci; const b = w.querySelector(".mn-bd"); if (b && K && !K.tanya && K.y && b.scrollTop !== K.y) b.scrollTop = K.y;
  if (!!K !== terkunci) { terkunci = !!K; document.body.style.overflow = terkunci ? "hidden" : ""; }
  if (K && !sama) { const t = w.querySelector(".mn-ttp"); if (t) t.focus({ preventScroll: true }); }
}
function dmGambar() {
  dmGambarLayar(); dmGambarKartu();
  // satu entri riwayat peramban selama ada yang terbuka: tombol Kembali di HP menutup kartu atau daftarnya, bukan meninggalkan halaman
  if (!jejak && (S.kartu || S.hp && !lebar())) try { history.pushState({ dmMaster: 1 }, ""); jejak = true; } catch (x) { /* Kembali meninggalkan halaman */ }
}
function kabar(t) { clearTimeout(jam); dmEl_("mn-pesan").innerHTML = t ? `<span>${e(t)}</span>` : ""; if (t) jam = setTimeout(() => kabar(""), 5000); }
const gulirKe = y => setTimeout(() => scrollTo({ top: y, behavior: "instant" }), 0);

/* ---------- server ---------- */
function dmMuat(diam, usai) {
  const s = S, n = s.urut; if (!diam) { s.galat = ""; dmGambar(); }
  dmKirim_("getDataMaster").then(d => { if (s !== S || S.urut !== n || diam && (S.kartu && !usai || S.sibuk)) return; const awal = !S.data; dmTerimaData(d); if (usai) usai(); dmGambar(); if (awal && typeof rjdMasuk_ === "function") rjdMasuk_([...document.querySelectorAll("#mn-app > *")], { akar: "blok" }); },
    g => { if (s !== S || diam) return; S.galat = g.message; dmGambar(); });
}
/** Satu pintu semua tulisan. usai(d) berjalan sesudah isi sheet terkini dari server terpasang. */
function dmKirimUbah(rute, tanda, muatan, usai) {
  if (S.sibuk) return; const s = S, K = S.kartu, nama = "master-" + tanda, kunci = rjdKunciIsian_(nama, muatan); S.sibuk = tanda; K.psn = ""; kabar(""); dmGambar();
  dmKirim_(rute, Object.assign({ idPermintaan: kunci }, muatan)).then(d => {
    rjdKunciLepas_(nama); if (s !== S) return; S.sibuk = ""; if (d.tanya) { K.mirip = d.tanya; K.psn = "Jawab dulu: klien yang sama atau bukan?"; dmGambar(); return; }
    dmTerimaData(d); S.kartu = null; usai(d); dmGambar();
  }, g => { if (!g.jaringan) rjdKunciLepas_(nama); if (s !== S) return; S.sibuk = ""; delete K.tanya; K.psn = g.jaringan ? g.message + " Tekan lagi; tidak akan tercatat dua kali." : g.message; dmGambar(); });
}

/* ---------- menyimpan ---------- */
const emailSah = s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s), bulat = s => !s || /^(\d+|\d{1,3}(\.\d{3})+)$/.test(s);
function dmPeriksa(K) {
  const m = K.m, f = K.f, lain = S.data[m].filter(x => !K.x || x.id !== K.x.id), nama = f.nama.trim(); if (!nama) return "Nama wajib diisi.";
  const s = lain.find(x => x.nama.toLowerCase().replace(/\s+/g, " ") === nama.toLowerCase().replace(/\s+/g, " ")); if (s && (!K.x || f.nama !== K.awal.nama)) return s.nama + " sudah ada" + (s.aktif ? ". Pakai yang sudah ada, atau bedakan namanya." : ", yang nonaktif. Aktifkan lagi saja, atau bedakan namanya.");
  if (m === "staf") {
    const em = f.email.trim().toLowerCase(); if (!emailSah(em)) return "Email Google wajib diisi lengkap, misalnya nama@gmail.com.";
    const d = lain.find(x => x.email === em); if (d) return "Email ini sudah dipakai " + d.nama + (d.aktif ? "." : ", yang nonaktif. Aktifkan lagi saja.");
    if (!f.peran) return "Pilih Role dulu."; if (f.peran === "produksi" && !f.semua && !f.bagian.length) return "Pilih bagiannya, atau Semua bagian.";
  }
  if (m === "line") { if (!f.lokasi.trim()) return f.lokasiBaru ? "Nama lokasi baru belum diisi." : "Lokasi wajib dipilih."; if (!bulat(f.operator.trim())) return "Operator diisi angka bulat."; if (!bulat(f.kapasitas.trim())) return "Kapasitas diisi angka bulat."; if (f.email.trim() && !emailSah(f.email.trim())) return "Email kepala line belum lengkap."; }
  if (m === "klien") {
    if (mirip(K)) return "Jawab dulu: klien yang sama atau bukan?"; const em = f.email.map(x => x.trim().toLowerCase()).filter(Boolean), salah = em.find(x => !emailSah(x)); if (salah) return salah + " belum lengkap sebagai email.";
    const d = lain.find(x => x.email.some(y => em.includes(y))); if (d) return "Email itu sudah dipakai " + d.nama + (d.aktif ? "." : ", yang nonaktif."); if (!bulat(f.batas.trim()) || !bulat(f.hari.trim())) return "Batas piutang dan tempo diisi angka.";
  }
  return "";
}
/** Medan yang benar-benar berubah. Baru = semua yang boleh diisi peran ini. */
function muatanIsi(K) {
  const m = K.m, f = K.f, rata = o => { const b = {}; Object.keys(KOSONG[m]).forEach(k => { b[k] = Array.isArray(o[k]) ? o[k].map(v => v.trim()).filter(Boolean) : o[k].trim(); }); if (m === "staf") { if (o.semua || b.peran !== "produksi") b.bagian = []; if (b.peran !== "produksi" || !(o.semua || b.bagian.includes("Sewing"))) b.line = []; } if (m === "klien" && !b.pph) b.dasar = ""; return b; };
  const kini = rata(f), dulu = rata(K.awal), boleh = k => m === "line" ? k !== "email" || hak().emailKepala : m === "klien" ? (["termin", "pph", "dasar", "batas", "hari"].includes(k) ? hak().bayar : hak().kontak) : true, isi = {};
  Object.keys(kini).forEach(k => { if (boleh(k) && (K.x ? JSON.stringify(kini[k]) !== JSON.stringify(dulu[k]) : true)) isi[k] = kini[k]; });
  if (m === "staf" && K.x && f.semua !== K.awal.semua && kini.peran === "produksi") isi.bagian = kini.bagian;
  return isi;
}
const berubah = K => Object.keys(muatanIsi(K)).length > 0 && (!!K.x || JSON.stringify(K.f) !== JSON.stringify(K.awal));
function dmSimpan(yakin) {
  const K = S.kartu, m = K.m, f = K.f; if (S.sibuk) return; if (!berubah(K)) { K.psn = K.x ? "Belum ada yang diubah." : "Nama wajib diisi."; return; } K.psn = dmPeriksa(K); if (K.psn) return;
  const jadiOwner = m === "staf" && f.peran === "full" && (!K.x || K.x.peran !== "full"), id = K.x ? K.x.id : "", nama = f.nama.trim();
  if (jadiOwner && !yakin) { K.tanya = { judul: "Jadikan Owner?", isi: `<b>${e(nama)}</b> akan bisa membuka semuanya, termasuk gaji, laporan pajak, dan daftar staf ini.`, ya: "Ya, jadikan Owner", lakukan: () => dmSimpan(true) }; return; }
  const p = { data: m, id, isi: muatanIsi(K) }; if (jadiOwner) p.yakinOwner = true; if (m === "staf" && f.peran === "produksi" && f.semua) p.semuaBagian = true; if (m === "klien" && !id) p.bukan = f.bukan;
  dmKirimUbah("simpanDataMaster", "simpan", p, () => { if (!id) { S.cari = ""; S.mati = false; } kabar(nama + (id ? " tersimpan." : " ditambahkan.")); });
}
function status(yakin) {
  const K = S.kartu, x = K.x, m = K.m; if (S.sibuk) return;
  if (x.aktif && !yakin) { K.tanya = { judul: "Nonaktifkan " + x.nama + "?", isi: { staf: "Langsung tidak bisa masuk lagi di semua perangkatnya. Catatan yang pernah dibuatnya tetap ada.", line: "Tidak muncul lagi saat membagi potongan. Potongan dan setoran lamanya tetap ada.", klien: "Tidak muncul lagi saat membuat order baru. Order, invoice, dan piutangnya tetap ada." }[m], ya: "Ya, nonaktifkan", lakukan: () => status(true) }; return; }
  dmKirimUbah("statusDataMaster", "status", { data: m, id: x.id, aktif: !x.aktif }, d => kabar(x.nama + (x.aktif ? " dinonaktifkan" + (d.sesiDicabut ? " dan dikeluarkan dari " + d.sesiDicabut + " perangkat." : ".") : " aktif lagi.")));
}
function buka(id) {
  const m = S.macam, x = id ? S.data[m].find(y => y.id === id) : null, f = isian(m, x); if (id && !x) { S.kartu = null; dmMuat(true, () => { if (S.data[m] && S.data[m].some(y => y.id === id)) buka(id); }); return; }
  kabar(""); S.kartu = { kunci: m + "|" + id + "|" + Date.now(), m, x, f, awal: JSON.parse(JSON.stringify(f)), psn: "", y: 0 };
}

/* ---------- aksi: data-dm -> yang dikerjakan ---------- */
const AK = {
  muat: () => { dmMuat(); return false; }, macam: v => { S.macam = v; S.hp = true; S.cari = ""; S.mati = false; if (!lebar()) gulirKe(0); }, kembali: () => { S.hp = false; S.cari = ""; }, mati: () => { S.mati = !S.mati; },
  buka: v => buka(v), tambah: () => buka(""), simpan: () => dmSimpan(), status: () => status(), bataltanya: () => { delete S.kartu.tanya; }, yatanya: () => { const t = S.kartu.tanya; if (!t.kirim) t.lakukan(); },
  tutup: () => { const K = S.kartu; if (S.sibuk) return false; if (K.tanya) { delete K.tanya; return; } if (bolehUbah(K.m) && berubah(K)) K.tanya = { judul: "Tutup tanpa menyimpan?", isi: "Yang sudah Anda isi akan hilang.", ya: "Ya, tutup", lakukan: () => { S.kartu = null; } }; else S.kartu = null; },
  luar: (v, t, ev) => { if (ev.target !== t || turun !== t) return false; return AK.tutup(); },   // menyeret pilihan teks keluar dari kartu bukan menutup kartunya
  peran: v => { S.kartu.f.peran = v; }, jenis: v => { S.kartu.f.jenis = v; }, bukan: v => { S.kartu.f.bukan.push(v); },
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
  const t = ev.target; if (!diSini(t)) return; if (t.id === "dm-cari") { S.cari = t.value; dmPasangIsi(dmEl_("dm-isi"), isiDaftar()); return; }   // kotaknya sendiri tidak digambar ulang: papan ketik HP tetap terbuka
  const i = t.dataset.i, K = S.kartu; if (!i || !K || t.tagName === "SELECT") return; const p = i.split("."); if (p.length > 1) K.f[p[0]][+p[1]] = t.value; else K.f[i] = t.value;
  if (K.psn) { K.psn = ""; const z = $("#mn-lapis .mn-psn"); if (z) z.remove(); } if (i === "nama" && K.m === "klien" && !K.x) dmPasangIsi(dmEl_("dm-mirip"), kotakMirip(K));
});
document.addEventListener("change", ev => {
  const t = ev.target, K = S.kartu; if (!diSini(t) || !K || !t.dataset.i) return; const i = t.dataset.i, f = K.f;
  if (t.tagName !== "SELECT") { if ((i === "batas" || i === "kapasitas") && /^[\d.]+$/.test(t.value.trim())) { f[i] = t.value = ribu(String(+t.value.replace(/\./g, "")) === "0" ? "" : +t.value.replace(/\./g, "")); } return; }
  K.psn = ""; if (i === "lokasi") { f.lokasiBaru = t.value === "+"; f.lokasi = f.lokasiBaru ? "" : t.value; } else f[i] = t.value; dmGambar(); if (i === "lokasi" && f.lokasiBaru) { const z = $('#mn-lapis input[data-i="lokasi"]'); if (z) z.focus(); }
});
document.addEventListener("keydown", ev => {
  if (ev.key === "Escape" && S.kartu && !(window.RJD_CARI && window.RJD_CARI.buka)) { if (AK.tutup() !== false) dmGambar(); return; }
  if (ev.key !== "Enter" || ev.isComposing || !S.kartu || S.kartu.tanya || ev.target.tagName !== "INPUT" || !diSini(ev.target)) return; const x = $('#mn-lapis [data-dm="simpan"]'); if (x) { ev.preventDefault(); x.click(); }
});
addEventListener("popstate", () => { if (!jejak) return; jejak = false; if (S.kartu) { if (S.sibuk) { dmGambar(); return; } AK.tutup(); dmGambar(); } else if (S.hp && !lebar()) { AK.kembali(); dmGambar(); } else history.back(); });
let lb = lebar(); addEventListener("resize", () => { if (lebar() !== lb) { lb = lebar(); if (S.data) dmGambar(); } });
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.data && DM_ID_TOKEN && Date.now() - S.waktu > 180000 && !S.kartu && !S.sibuk) dmMuat(true); });
const layarHp = window.visualViewport, ukur = () => { const w = dmEl_("mn-lapis"); if (w) { w.style.setProperty("--mn-t", Math.round(layarHp.height) + "px"); w.style.setProperty("--mn-y", Math.round(layarHp.offsetTop) + "px"); } }; if (layarHp) { layarHp.addEventListener("resize", ukur); layarHp.addEventListener("scroll", ukur); }

window.dmBuka_ = () => { if (layarHp) ukur(); if (!S.data) dmMuat(); else dmGambar(); };
/** Keluar: data orang sebelumnya tidak boleh tertinggal di layar maupun di ingatan halaman. */
window.dmKosongkan_ = () => { S = AWAL(); kabar(""); dmGambarKartu(); dmEl_("mn-app").innerHTML = ""; dmEl_("mn-app").__dm = ""; };
})();

(function () {
  const mulai = function () { dmPasangKerangka_(); DM_ID_TOKEN = dmBacaSesi_(); if (DM_ID_TOKEN) dmMulai(); else dmTampilLogin_(""); };
  if (typeof rjdSaatDomSiap_ === "function") rjdSaatDomSiap_(mulai); else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mulai); else mulai();
})();
