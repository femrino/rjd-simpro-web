/**
 * simpro-nota-subkon.js -- halaman /p/subkon.html: nota pembayaran subkon (21 Des 2026, SPEC-NOTA-SUBKON.md).
 * Butuh gs >= @535 (nota-subkon.js: getNotaSubkon dan rute tulisnya; tarif lewat simpanDataMaster data "subkon"), @545 untuk potong kasbon di kartu bayar, @546 untuk DP lebih dari sekali per order (getKasDPSubkon), @550 untuk menghapus nota yang batal (hapusNotaSubkon), dan @590 untuk DP di atas batas 30% (hak.lewatDP, hanya pemilik).
 *
 * Empat tab: Belum ditagih (setoran yang sudah diterima, dicentang lalu dibuat nota), Nota, DP, Tarif. Admin membuat nota dan mengisi tarif, finance membayar, owner menyetujui
 * dan membatalkan. Haknya dijawab server (S.data.hak) dan ditegakkan di sana; di sini tombolnya saja yang tidak digambar.
 *
 * ANGKANYA DIHITUNG SERVER. Rincian sebelum nota disimpan dihitung juga di sini (nskSusun) supaya orangnya melihat totalnya, lalu total itu dikirim balik: kalau server
 * menghitung lain, notanya ditolak dan orangnya diminta memeriksa lagi. Setiap tulisan dijawab dengan isi sheet terkini, jadi yang tergambar bukan tebakan layar.
 *
 * Kerangkanya disusun berkas ini seperti simpro-master.js, karena template tidak punya cabang untuk rute ini. GAYANYA MENUMPANG simpro-mesin.css (kelas mn-, id mn-app,
 * mn-lapis, mn-pesan) dan simpro-master.css (dm-), ditambah simpro-nota-subkon.css (nk-). Semua nama JS tingkat atas berawalan nsk.
 */
const NSK_OAUTH_CLIENT_ID = "1004242498410-6g4palcfo8p4kifmpkhnu1b9eaq424nl.apps.googleusercontent.com";
const NSK_API_URL = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";
let NSK_ID_TOKEN = null;

// ---------- kerangka ----------
function nskEl_(id) { return document.getElementById(id); }
function nskPasangKerangka_() {
  if (nskEl_("mn-wrap")) return;
  // Tautan Produksi menandai menu staf; yang tidak tertulis di sini dilengkapi rjdSusunMenu_ (simpro-global.js)
  const menu = [["/", "Beranda"], ["/p/dashboard.html", "Dashboard"], ["/p/order-list.html", "Orderan"], ["/p/produksi.html", "Produksi"], ["/p/pengiriman.html", "Pengiriman"], ["/p/invoice.html", "Invoice"],
    ["/p/kas.html", "Buku Kas"], ["/p/subkon.html", "Nota Subkon", true], ["/p/master.html", "Data Master"], ["/p/tracking.html", "Portal Klien"]];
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
    '<div class="mn-app nk-app hidden" id="mn-app"></div></div>';
  const frag = document.createDocumentFragment();
  while (div.firstChild) frag.appendChild(div.firstChild);
  document.body.insertBefore(frag, document.body.firstChild);
  [["mn-lapis", ""], ["mn-pesan", "status"]].forEach(function (x) { const k = document.createElement("div"); k.id = x[0]; k.className = "mn-app nk-app"; if (x[1]) k.setAttribute("role", x[1]); document.body.appendChild(k); });
  nskEl_("mn-nav-logout").addEventListener("click", nskLogout);
  nskEl_("mn-menu-logout").addEventListener("click", nskLogout);
}
function nskShow_(id) { ["mn-login-box", "mn-app"].forEach(function (x) { nskEl_(x).classList.toggle("hidden", x !== id); }); }

// ---------- sesi (pola Data Master; sesi perangkatnya diurus simpro-global.js) ----------
function nskBacaSesi_() {
  try { const raw = localStorage.getItem("db_session"); if (!raw) return null; const d = JSON.parse(raw); if (!d.exp || d.exp * 1000 <= Date.now()) return null; return d.token; } catch (e) { return null; }
}
function nskSimpanSesi_(token) {
  try { const p = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); localStorage.setItem("db_session", JSON.stringify({ token: token, exp: p.exp })); } catch (e) { /* private mode */ }
}
function nskTampilLogin_(pesan) {
  nskShow_("mn-login-box");
  const p = nskEl_("mn-login-pesan"); p.textContent = pesan || ""; p.classList.toggle("hidden", !pesan);
  nskEl_("mn-nav-logout").classList.add("hidden");
  if (nskPasangTombolGoogle_() || nskEl_("nsk-gsi")) return;
  const s = document.createElement("script");
  s.id = "nsk-gsi"; s.src = "https://accounts.google.com/gsi/client"; s.async = true;
  s.onload = function () { if (!NSK_ID_TOKEN) nskPasangTombolGoogle_(); };
  document.head.appendChild(s);
}
function nskHandleGoogleLogin(response) { NSK_ID_TOKEN = response.credential; nskSimpanSesi_(response.credential); nskMulai(); }
function nskPasangTombolGoogle_() {
  if (typeof google === "undefined" || !google.accounts) return false;
  google.accounts.id.initialize({ client_id: NSK_OAUTH_CLIENT_ID, callback: nskHandleGoogleLogin });
  const t = nskEl_("mn-google-btn"); if (t && !t.childNodes.length) google.accounts.id.renderButton(t, { theme: "outline", size: "large", width: 260 });
  return true;
}
function nskLogout() {
  NSK_ID_TOKEN = null; try { localStorage.removeItem("db_session"); } catch (e) { /* private mode */ }
  if (typeof google !== "undefined" && google.accounts) google.accounts.id.disableAutoSelect();
  if (typeof nskKosongkan_ === "function") nskKosongkan_();
  nskTampilLogin_("");
}
function nskMulai() { if (typeof rjdJagaHalaman === "function") rjdJagaHalaman(NSK_ID_TOKEN, NSK_API_URL, nskMulaiIsi_); else nskMulaiIsi_(); }
function nskMulaiIsi_() { nskEl_("mn-nav-logout").classList.remove("hidden"); nskShow_("mn-app"); nskBuka_(); }

// ---------- API ----------
/** Galat jaringan DIBEDAKAN dari penolakan server: hanya yang pertama yang boleh mempertahankan kunci kiriman. */
function nskKirim_(action, payload) {
  return fetch(NSK_API_URL, { method: "POST", body: JSON.stringify({ idToken: NSK_ID_TOKEN, action: action, payload: payload || {} }) })
    .then(function (r) { return r.text(); }).then(null, function () { const g = new Error("Jawaban server tidak sampai, sambungannya terputus."); g.jaringan = true; throw g; })
    .then(function (teks) {
      let d; try { d = JSON.parse(teks); } catch (e) { const g = new Error("Jawaban server tidak terbaca."); g.jaringan = true; throw g; }   // halaman galat Google: tidak diketahui tercatat atau belum
      if (!d || !d.success) throw new Error((d && d.error) || "Permintaan ditolak server.");
      return d;
    });
}
/** Foto bukti dikecilkan di perangkat (paling lebar 1280 px) sebelum dikirim. -> { base64, mime, nama, kb } */
function nskKecilkanFoto_(f) {
  return new Promise(function (ok, gagal) {
    const url = URL.createObjectURL(f), img = new Image(), tolak = function (t) { URL.revokeObjectURL(url); gagal(new Error(t)); };
    img.onload = function () {
      try {
        const r = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); const u = c.toDataURL("image/jpeg", 0.75), b = u.split(",")[1]; if (!b) throw new Error("kanvas kosong");
        URL.revokeObjectURL(url); ok({ base64: b, mime: "image/jpeg", nama: f.name, kb: Math.round(u.length * 0.75 / 1024) });
      } catch (e) { tolak("Foto tidak bisa diperkecil di perangkat ini. Coba foto lain."); }
    };
    img.onerror = function () { tolak("Berkas itu bukan gambar."); }; img.src = url;
  });
}

// ============================================================ layar
(function () {
"use strict";
const e = s => String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"), $ = s => document.querySelector(s), lebar = () => innerWidth >= 1000;
const GBR = { kanan: ["M9 6l6 6l-6 6"], tutup: ["M6 6l12 12", "M18 6L6 18"], tambah: ["M12 5v14", "M5 12h14"], cetak: ["M7 9V3h10v6", "M7 18H4v-8h16v8h-3", "M7 14h10v7H7z"], foto: ["M4 8h3l2-3h6l2 3h3v11H4z", "M12 16.5a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7"], hapus: ["M4 7h16", "M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7", "M6 7l.9 11.6A1.5 1.5 0 0 0 8.4 20h7.2a1.5 1.5 0 0 0 1.5-1.4L18 7", "M10 11v5.5M14 11v5.5"] };
const ik = (n, u = 18, w = 2) => `<svg aria-hidden="true" width="${u}" height="${u}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${GBR[n].map(d => `<path d="${d}"/>`).join("")}</svg>`;
const TAB = [["belum", "Belum ditagih"], ["nota", "Nota"], ["dp", "DP"], ["tarif", "Tarif"]];
const SARING = [["", "Semua", () => true], ["setuju", "Perlu disetujui", n => n.status === "Menunggu Persetujuan"], ["belum", "Belum lunas", n => n.status === "Terbit" || n.status === "Dibayar Sebagian"], ["draf", "Draf", n => n.status === "Draf"], ["lunas", "Lunas", n => n.status === "Lunas"], ["batal", "Batal", n => n.status === "Batal"]];
const SEBUT = { "Menunggu Persetujuan": "Perlu disetujui", "Dibayar Sebagian": "Dibayar sebagian", "Terbit": "Belum dibayar", "Lunas Terpotong": "Habis dipotong" }, WARNA = { "Menunggu Persetujuan": "nk-kuning", "Dibayar Sebagian": "nk-biru", "Terbit": "nk-biru", "Disetujui": "nk-biru", "Dibayar": "nk-hijau", "Lunas": "nk-hijau", "Lunas Terpotong": "nk-abu", "Draf": "nk-abu", "Batal": "nk-abu", "Menunggu kas": "nk-kuning" };

/* ---------- keadaan ---------- */
/* kartu = { j: jenis kartu, id, f: isian, awal, psn, tanya, dari: kartu sebelumnya } */
const AWAL = () => ({ data: null, galat: "", tab: "belum", pilih: [], saring: "", mati: false, kartu: null, sibuk: "", waktu: 0, urut: 0, bukaNanti: "" });
let S = AWAL(), jejak = false, terkunci = false, turun = null, jam = 0;

/* ---------- menyebut ---------- */
const ribu = n => (n < 0 ? "-" : "") + String(Math.abs(Math.round(n * 100) / 100)).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, "."), rp = n => (n < 0 ? "-Rp " : "Rp ") + ribu(Math.abs(n)), angka = s => { const t = String(s).trim(); return /^(\d+|\d{1,3}(\.\d{3})+)$/.test(t) ? +t.replace(/\./g, "") : NaN; };
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"], tg = v => { const c = /^(\d{4})-(\d\d)-(\d\d)/.exec(v || ""); return c ? `${+c[3]} ${BULAN[c[2] - 1]}${c[1] === S.data.hariIni.slice(0, 4) ? "" : " " + c[1]}` : ""; };
const po = id => String(id || "").replace("/", " "), unik = a => a.filter((x, i) => x && a.indexOf(x) === i), jenis = b => b.style || b.artikel || "Tanpa nama", hak = () => S.data.hak, cap = s => `<span class="nk-cap ${WARNA[s] || "nk-abu"}">${e(SEBUT[s] || s)}</span>`;
const cariNota = id => S.data.nota.find(n => n.id === id), cariDP = id => S.data.dp.find(x => x.id === id), semuaKiriman = () => S.data.subkon.flatMap(s => s.kiriman.map(k => Object.assign({ sub: s }, k))), terpilih = () => semuaKiriman().filter(k => S.pilih.includes(k.id));
const bisaPilih = k => !k.halangan && !k.kurangTarif, judulKiriman = k => unik(k.baris.map(jenis)).join(", "), warnaKiriman = k => k.baris.filter(b => b.qty).map(b => `${b.warna || "Tanpa warna"} ${ribu(b.qty)}`).join(", ");
const tarifSama = k => { const t = unik(k.baris.filter(b => b.qty).map(b => b.tarif)); return t.length === 1 ? t[0] : 0; }, tarifDi = (sub, b) => S.data.tarif.find(t => t.bagian[0].toLowerCase() === sub.lokasi.toLowerCase() && [1, 2, 3].every(i => String(t.bagian[i] || "").toLowerCase() === String([, b.brand, b.artikel, b.style][i] || "").toLowerCase()));

/* ---------- menyusun nota di layar: kembaran nsSusun_ di gs, yang menghitung ulang dan menolak kalau beda ---------- */
function nskSusun(ids, koreksi) {
  const k = semuaKiriman().filter(x => ids.includes(x.id)).sort((a, b) => a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : a.id < b.id ? -1 : 1), N = { sub: k[0] && k[0].sub, kiriman: k, perPO: [], pcs: 0, subtotal: 0, potong: 0 };
  k.forEach(x => x.baris.forEach(b => { if (!b.qty) return; let p = N.perPO.find(y => y.po === b.po); if (!p) N.perPO.push(p = { po: b.po, baris: [], potongan: [], subtotal: 0, potong: 0 }); p.baris.push(b); p.subtotal += b.jumlah; N.pcs += b.qty; N.subtotal += b.jumlah; }));
  koreksi.forEach(x => { const p = N.perPO.find(y => y.po === x.po) || N.perPO[0], n = angka(x.jumlah); if (p && n > 0) { p.potong += n; p.potongan.push({ alasan: "Koreksi", keterangan: x.keterangan, jumlah: n }); } });
  S.data.dp.slice().reverse().forEach(d => { const p = N.perPO.find(y => y.po === d.po); if (!p || !N.sub || d.line !== N.sub.id || d.status !== "Dibayar") return; const n = Math.min(d.sisa, p.subtotal - p.potong); if (n > 0) { p.potong += n; p.potongan.push({ alasan: "Uang muka", ref: d.id, jumlah: n }); } });
  N.perPO.forEach(p => { N.potong += p.potong; }); N.total = N.subtotal - N.potong;
  N.perlu = [N.total > S.data.atur.batas ? "nilainya di atas " + rp(S.data.atur.batas) : "", koreksi.length ? "ada koreksi" : ""].filter(Boolean).join(" dan "); return N;
}
const rinciPO = p => `<div class="nk-po"><div class="nk-pj"><b>${e(po(p.po))}</b><span>${rp(p.subtotal)}</span></div>${p.baris.map(b => `<p><span>${e(jenis(b))}${b.warna ? ", " + e(b.warna) : ""}<small>${tg(b.tanggal)}, ${ribu(b.qty)} pcs x ${ribu(b.tarif)}</small></span><span>${ribu(b.jumlah)}</span></p>`).join("")}${p.potongan.map((x, i) => `<p class="nk-ptg"><span>${x.alasan === "Koreksi" ? "Koreksi" : "Potong DP " + e(x.ref)}${x.keterangan ? `<small>${e(x.keterangan)}</small>` : ""}</span><span>-${ribu(x.jumlah)}</span></p>`).join("")}</div>`;
const perPO = n => { const a = []; n.baris.forEach(b => { let p = a.find(y => y.po === b.po); if (!p) a.push(p = { po: b.po, baris: [], potongan: [], subtotal: 0 }); p.baris.push(b); p.subtotal += b.jumlah; }); n.potongan.forEach(x => { const p = a.find(y => y.po === x.po); if (p) p.potongan.push(x); }); return a; };

/* ---------- tab Belum ditagih ---------- */
const barisKiriman = k => { const b = bisaPilih(k), t = tarifSama(k); return `<label class="nk-kr${b ? "" : " nk-tahan"}"><input type="checkbox" data-pilih="${e(k.id)}"${S.pilih.includes(k.id) ? " checked" : ""}${b && hak().buat ? "" : " disabled"}><span class="nk-n">${e(judulKiriman(k))}</span><span class="nk-p">${k.kurangTarif ? '<i class="mn-kun">Tarif belum ada</i>' : rp(k.jumlah)}</span><span class="nk-k">${tg(k.tanggal)}, ${e(k.po.map(po).join(", "))}${hak().koreksi ? ` <a class="mn-tt nk-ktaut" href="/p/produksi.html?koreksi=${encodeURIComponent(k.id)}" target="_blank" rel="noopener" data-nk-kor aria-label="Koreksi setoran ${e(k.id)}">Koreksi</a>` : ""}${k.halangan ? `<em>${e(k.halangan.charAt(0).toUpperCase() + k.halangan.slice(1))}</em>` : ""}</span><span class="nk-s">${ribu(k.pcs)} pcs${t ? " x " + ribu(t) : ""}</span></label>`; };
const barisTabelKiriman = k => { const b = bisaPilih(k), t = tarifSama(k); return `<tr class="${b ? "" : "nk-tahan"}"><td><input type="checkbox" aria-label="Pilih setoran ${e(k.id)}" data-pilih="${e(k.id)}"${S.pilih.includes(k.id) ? " checked" : ""}${b && hak().buat ? "" : " disabled"}></td><td>${tg(k.tanggal)}</td><td>${e(k.po.map(po).join(", "))}</td><td><b>${e(judulKiriman(k))}</b><small>${e(warnaKiriman(k))}</small>${hak().koreksi ? ` <a class="mn-tt nk-ktaut" href="/p/produksi.html?koreksi=${encodeURIComponent(k.id)}" target="_blank" rel="noopener" data-nk-kor aria-label="Koreksi setoran ${e(k.id)}">Koreksi</a>` : ""}</td><td class="dm-ang">${ribu(k.pcs)}</td><td class="dm-ang">${t ? ribu(t) : k.kurangTarif ? "" : "beberapa"}</td><td class="dm-ang">${k.kurangTarif ? '<span class="mn-kun">Tarif belum ada</span>' : rp(k.jumlah)}${k.halangan ? `<small>${e(k.halangan.charAt(0).toUpperCase() + k.halangan.slice(1))}</small>` : ""}</td></tr>`; };
const kakiSub = s => { const T = unik(s.kiriman.flatMap(k => k.baris.filter(b => b.qty && b.tarif === null).map(b => (tarifDi(s, b) || {}).id))).map(id => S.data.tarif.find(t => t.id === id)); return T.map(t => `<div class="nk-awas"><span>Tarif <b>${e(t.bagian[3] || t.nama)}</b> belum diisi, jadi belum bisa dibuat nota.</span>${hak().tarif ? `<button type="button" class="mn-btn mn-kc" data-nk="tarif" data-v="${e(t.id)}">Isi tarif</button>` : ""}</div>`).join("") + s.kembali.map(k => `<p class="nk-rtn">${tg(k.tanggal)}: ${ribu(k.pcs)} pcs ${e(k.style.join(", "))} dikembalikan tanpa dijahit, tidak dibayar.</p>`).join(""); };
const jumlahSub = s => s.kiriman.reduce((n, k) => n + k.jumlah, 0), isiSub = s => (lebar() ? `<table class="nk-tb"><colgroup><col style="width:46px"><col style="width:9%"><col style="width:24%"><col style="width:30%"><col style="width:9%"><col style="width:9%"><col></colgroup><thead><tr><th></th><th>Disetor</th><th>Order</th><th>Pekerjaan</th><th class="dm-ang">Pcs</th><th class="dm-ang">Tarif</th><th class="dm-ang">Jumlah</th></tr></thead><tbody>${s.kiriman.map(barisTabelKiriman).join("")}</tbody></table>` : s.kiriman.map(barisKiriman).join("")) + kakiSub(s);
const kartuSub = s => `<div class="mn-kartu nk-sub"><div class="mn-kj"><h2>${e(s.nama)}</h2>${jumlahSub(s) ? `<span><b>${rp(jumlahSub(s))}</b></span>` : ""}</div>${isiSub(s)}</div>`;
function tabBelum() {
  const ada = S.data.subkon.filter(s => s.kiriman.length || s.kembali.length), kosong = S.data.subkon.filter(s => !s.kiriman.length && !s.kembali.length), L = S.data.lama;
  return (ada.length ? ada.map(kartuSub).join("") : `<div class="mn-kartu mn-ksg"><b>Semua setoran sudah ditagih</b>Setoran subkon yang baru diterima Finishing muncul di sini.</div>`) +
    `<p class="nk-ket">${kosong.length ? `Tidak ada yang belum ditagih dari ${e(kosong.map(s => s.nama).join(", "))}. ` : ""}Yang tampil setoran mulai ${tg(S.data.atur.mulai)}.${hak().atur ? ' <button type="button" class="mn-tt" data-nk="atur">Atur</button>' : ""}</p>` +
    (L.length ? `<button type="button" class="mn-tt" data-nk="mati">${S.mati ? "Sembunyikan" : "Lihat"} ${L.length} setoran yang ditandai sudah dibayar</button>${S.mati ? `<div class="mn-kartu">${L.map((x, i) => `<div class="mn-r nk-diam${i ? "" : " mn-awal"}"><span class="mn-n">${e(x.nama)}, ${ribu(x.pcs)} pcs</span><span class="mn-p dm-p">${hak().tandai ? `<button type="button" class="mn-tt" data-nk="urungtandai" data-v="${e(x.kiriman)}">Urungkan</button>` : ""}</span><span class="mn-k">${e(po(x.po))}. ${e(x.idKas || x.catatan)}</span></div>`).join("")}</div>` : ""}` : "");
}
const bilah = () => { const k = terpilih(); if (!k.length || S.tab !== "belum") return ""; return `<div class="nk-bilah"><div><b>${rp(k.reduce((n, x) => n + x.jumlah, 0))}</b><span>${k.length} setoran, ${ribu(k.reduce((n, x) => n + x.pcs, 0))} pcs</span></div>${k.length === 1 && hak().tandai ? '<button type="button" class="mn-btn" data-nk="tandai">Sudah dibayar</button>' : ""}<button type="button" class="mn-btn mn-ut" data-nk="buat">Buat nota</button></div>`; };

/* ---------- tab Nota, DP, Tarif ---------- */
const barisNota = (n, i) => `<button type="button" class="mn-r${i ? "" : " mn-awal"}" data-nk="nota" data-v="${e(n.id)}"><span class="mn-n">${e(n.nama)}</span><span class="mn-p dm-p">${rp(n.total)}</span>${ik("kanan", 16)}<span class="mn-k">${n.no ? e(n.no) + ", " + tg(n.tanggal) : "Belum bernomor"}</span><span class="mn-s">${cap(n.status)}${n.status === "Dibayar Sebagian" ? `<small>sisa ${rp(n.sisa)}</small>` : ""}</span></button>`;
const tabelNota = a => `<table class="nk-tb"><colgroup><col style="width:14%"><col style="width:8%"><col style="width:16%"><col style="width:22%"><col style="width:7%"><col style="width:14%"><col></colgroup><thead><tr><th>Nota</th><th>Tanggal</th><th>Subkon</th><th>Order</th><th class="dm-ang">Pcs</th><th class="dm-ang">Total</th><th class="dm-ang">Keadaan</th></tr></thead><tbody>${a.map(n => `<tr class="nk-klik" data-nk="nota" data-v="${e(n.id)}"><td><button type="button" class="dm-nm" data-nk="nota" data-v="${e(n.id)}">${e(n.no || "Draf")}</button></td><td>${tg(n.tanggal)}</td><td>${e(n.nama)}</td><td>${e(unik(n.baris.map(b => po(b.po))).join(", "))}</td><td class="dm-ang">${ribu(n.pcs)}</td><td class="dm-ang">${rp(n.total)}</td><td class="dm-ang">${cap(n.status)}${n.status === "Dibayar Sebagian" ? `<small>sisa ${rp(n.sisa)}</small>` : ""}</td></tr>`).join("")}</tbody></table>`;
const daftarNota = a => lebar() ? tabelNota(a) : a.map(barisNota).join("");
function tabNota() {
  const A = S.data.nota, pilih = SARING.find(x => x[0] === S.saring), a = A.filter(pilih[2]), utang = A.filter(SARING[2][2]).reduce((n, x) => n + x.sisa, 0);
  return `<div class="dm-cips nk-cips">${SARING.filter(x => !x[0] || A.some(x[2])).map(x => `<button type="button" class="dm-cip" data-nk="saring" data-v="${x[0]}" aria-pressed="${x[0] === S.saring}">${x[1]}${x[0] ? ` ${A.filter(x[2]).length}` : ""}</button>`).join("")}</div>` +
    `<div class="mn-kartu">${utang ? `<div class="mn-kj"><h2>Siap dibayar</h2><span><b>${rp(utang)}</b></span></div>` : ""}${a.length ? daftarNota(a) : `<div class="mn-ksg"><b>Belum ada nota</b>Centang setorannya di Belum ditagih, lalu tekan Buat nota.</div>`}</div>`;
}
const barisDP = (x, i) => `<button type="button" class="mn-r${i ? "" : " mn-awal"}" data-nk="dp" data-v="${e(x.id)}"><span class="mn-n">${e(x.nama)}</span><span class="mn-p dm-p">${rp(x.jumlah)}</span>${ik("kanan", 16)}<span class="mn-k">${e(po(x.po))}${x.lama ? `<em>Sudah ${x.umur} hari belum habis dipotong</em>` : ""}</span><span class="mn-s">${cap(x.status)}${x.status === "Dibayar" ? `<small>sisa ${rp(x.sisa)}</small>` : ""}</span></button>`;
const tabDP = () => `<div class="mn-kartu"><div class="mn-kj dm-kj"><div><h2>DP subkon</h2><span>Boleh lebih dari sekali. Totalnya paling besar ${S.data.persenDP}% dari potongan yang sudah diterima subkon. Di atas itu hanya owner, dengan alasan</span></div>${hak().buat ? `<button type="button" class="mn-btn" data-nk="ajukan">${ik("tambah", 16)}Ajukan DP</button>` : ""}</div>${S.data.dp.length ? S.data.dp.map((x, i) => barisDP(x, 1)).join("") : '<div class="mn-ksg"><b>Belum ada DP</b>Dipotong sendiri di nota berikutnya untuk order yang sama.</div>'}</div>`;
const barisTarif = (t, i) => `<button type="button" class="mn-r${i ? "" : " mn-awal"}" data-nk="tarif" data-v="${e(t.id)}"${hak().tarif ? "" : " disabled"}><span class="mn-n">${e(t.bagian[3] || t.nama)}</span><span class="mn-p dm-p">${t.harga ? "Rp " + ribu(t.harga) : '<span class="mn-kun">Belum diisi</span>'}</span>${ik("kanan", 16)}<span class="mn-k">${e([t.bagian[2], t.bagian[1]].filter(Boolean).join(", "))}</span><span class="mn-s">${t.pakai && t.pakai.n ? ribu(t.pakai.n) + " pcs disetor" : ""}</span></button>`;
const tarifSub = s => S.data.tarif.filter(t => t.aktif && t.bagian[0].toLowerCase() === s.lokasi.toLowerCase());
const tabTarif = () => { const a = S.data.subkon.map(s => [s, tarifSub(s)]).filter(x => x[1].length); return (a.length ? a.map(x => `<div class="mn-kartu nk-sub"><div class="mn-kj"><h2>${e(x[0].nama)}</h2><span>per pcs</span></div>${x[1].map(t => barisTarif(t, 1)).join("")}</div>`).join("") : '<div class="mn-kartu mn-ksg"><b>Belum ada pekerjaan subkon</b>Muncul sendiri begitu potongan dibagi ke line subkon.</div>') + '<p class="nk-ket">Tarif berlaku per subkon dan pekerjaan. Nota yang sudah dibuat memakai tarif waktu itu, tidak ikut berubah.</p>'; };

/* ---------- kartu ---------- */
const fl = (nama, isi, ket) => `<label class="mn-fl"><span>${nama}</span>${isi}${ket ? `<small>${ket}</small>` : ""}</label>`, inp = (k, v, x) => `<input data-i="${k}" value="${e(v)}" autocomplete="off" ${x || ""}>`, pilihan = (k, v, a) => `<select data-i="${k}">${a.map(o => `<option value="${e(o[0])}"${o[0] === v ? " selected" : ""}>${e(o[1])}</option>`).join("")}</select>`;
const bingkai = (judul, sub, isi, kaki, kelas) => { const K = S.kartu; return `<div class="mn-ov" data-nk="luar"><div class="mn-md mn-frm dm-frm ${kelas || ""}" role="dialog" aria-modal="true" aria-label="${e(judul)}"><header><div><h2>${e(judul)}</h2>${sub ? `<p>${e(sub)}</p>` : ""}</div><button type="button" class="mn-ttp" data-nk="tutup" aria-label="Tutup">${ik("tutup", 20, 1.8)}</button></header><div class="mn-bd">${isi}</div>${K.psn ? `<p class="mn-psn" role="alert">${e(K.psn)}</p>` : ""}${kaki ? `<div class="mn-kaki">${kaki}</div>` : ""}</div></div>`; };
const tb = (aksi, teks, utama, v) => `<button type="button" class="mn-btn${utama ? " mn-ut" : ""}" data-nk="${aksi}" data-v="${e(v || "")}"${S.sibuk ? " disabled" : ""}>${S.sibuk === aksi + (v || "") ? "Menyimpan..." : teks}</button>`, total = a => `<dl class="nk-tot">${a.map(x => `<div${x[2] ? ` class="${x[2]}"` : ""}><dt>${x[0]}</dt><dd>${x[1]}</dd></div>`).join("")}</dl>`;
const KARTU = {
  buat: K => {
    const N = nskSusun(K.ids, K.f.koreksi); if (!N.sub) return bingkai("Buat nota", "", '<p>Setorannya sudah tidak ada di daftar. Tutup, lalu pilih lagi.</p>', "");
    return bingkai("Nota untuk " + N.sub.nama, `${N.kiriman.length} setoran, ${ribu(N.pcs)} pcs`, `<div id="nk-rinci">${N.perPO.map(rinciPO).join("")}</div>` +
      K.f.koreksi.map((x, i) => `<div class="nk-kor"><div class="nk-pj"><b>Koreksi</b><button type="button" class="mn-tt" data-nk="korhapus" data-v="${i}">Hapus</button></div>${N.perPO.length > 1 ? fl("Order", pilihan("kor." + i + ".po", x.po, N.perPO.map(p => [p.po, po(p.po)]))) : ""}${fl("Dikurangi, Rp", inp("kor." + i + ".jumlah", x.jumlah, 'inputmode="numeric"'))}${fl("Sebabnya", inp("kor." + i + ".keterangan", x.keterangan, 'placeholder="Misalnya 3 pcs hilang" maxlength="200"'))}</div>`).join("") +
      `${K.f.koreksi.length < 5 ? `<button type="button" class="mn-tt nk-kiri" data-nk="kortambah">${K.f.koreksi.length ? "Tambah koreksi lain" : "Ada barang hilang atau salah hitung?"}</button>` : ""}${fl("Catatan, boleh kosong", inp("catatan", K.f.catatan, 'maxlength="300"'))}` +
      `<div id="nk-total">${totalBuat(N)}</div>`,
      tb("simpannota", "Simpan draf", 0, "draf") + tb("simpannota", "Terbitkan", 1, "terbit"));
  },
  nota: K => {
    const n = cariNota(K.id); if (!n) return bingkai("Nota", "", "<p>Notanya tidak ada lagi.</p>", ""); const H = hak(), hidup = n.bayar.filter(b => b.status !== "Dibatalkan"), bisaBayar = H.bayar && (n.status === "Terbit" || n.status === "Dibayar Sebagian") && !hidup.some(b => b.status === "Menunggu kas");
    const batal = n.status !== "Batal" && !hidup.length && (n.status === "Draf" ? H.buat : H.batal), kaki = (n.status === "Draf" && H.buat ? tb("terbitkan", "Terbitkan", 1, n.id) : "") + (n.status === "Menunggu Persetujuan" && H.setuju ? tb("setuju", "Setujui", 1, n.id) : "") + (bisaBayar ? `<button type="button" class="mn-btn mn-ut" data-nk="bayar" data-v="${e(n.id)}">Catat pembayaran</button>` : "");
    return bingkai(n.no || "Draf nota", `${n.nama}${n.kepala ? ", " + n.kepala : ""}. ${n.tanggal ? tg(n.tanggal) : "Belum diterbitkan"}`, `<div class="nk-atas">${cap(n.status)}<a class="mn-btn mn-kc" target="_blank" rel="noopener" href="/p/cetak.html?jenis=notasubkon&id=${encodeURIComponent(n.no || n.id)}">${ik("cetak", 15)}Cetak</a></div>${n.status === "Menunggu Persetujuan" ? `<p class="nk-info">Perlu persetujuan owner: ${e(n.perlu)}.</p>` : ""}${n.status === "Batal" ? `<p class="nk-info">Dibatalkan ${e(n.dibatalkan)}: ${e(n.alasanBatal)}</p>` : ""}` +
      perPO(n).map(rinciPO).join("") + total([["Ongkos jahit", rp(n.subtotal)]].concat(n.potong ? [["Dikurangi", "-" + rp(n.potong)]] : [], [["Total nota", rp(n.total), "nk-akhir"]], n.dibayar ? [["Sudah dibayar", rp(n.dibayar)], ["Sisa", rp(n.sisa), "nk-akhir"]] : [])) +
      (n.bayar.length ? `<div class="dm-rw"><b>Pembayaran</b>${n.bayar.map(b => barisBayar(b)).join("")}</div>` : "") + `<div class="dm-rw nk-oleh">Dibuat ${e(n.dibuat)}${n.disetujui ? ", disetujui " + e(n.disetujui) : ""}${n.catatan ? `<br>${e(n.catatan)}` : ""}</div>` + (batal ? `<button type="button" class="mn-tt dm-mt" data-nk="batalnota" data-v="${e(n.id)}">${n.status === "Draf" ? "Buang draf ini" : "Batalkan nota ini"}</button>` : "") +
      (n.status !== "Batal" || !H.hapus ? "" : n.bayar.length ? `<p class="nk-ket">Nota ini pernah dibayar dan Buku Kas masih menyebut nomornya, jadi tidak bisa dihapus.</p>` : `<button type="button" class="mn-tt dm-mt nk-hapus" data-nk="hapusnota" data-v="${e(n.id)}">${ik("hapus", 15)}Hapus ${n.no ? "nota" : "draf"} ini</button>`), kaki);
  },
  dp: K => {
    const x = cariDP(K.id), H = hak(); if (!x) return bingkai("DP", "", "<p>DP-nya tidak ada lagi.</p>", ""); const semua = S.data.dp.filter(y => y.line === x.line && y.po === x.po && y.status !== "Batal");
    return bingkai(x.id, `${x.nama}, ${po(x.po)}`, `<div class="nk-atas">${cap(x.status)}</div>${x.alasanLewat ? `<p class="nk-info">Di atas batas ${S.data.persenDP}%. Alasannya: ${e(x.alasanLewat)}</p>` : ""}${total([["Potongan yang diterima", ribu(x.qty) + " pcs"], ["Nilai pekerjaannya", rp(x.nilai)], ["DP", rp(x.jumlah), "nk-akhir"]].concat(x.bayar ? [["Sudah dipotong", rp(x.terpotong)], ["Sisa DP", rp(x.sisa), "nk-akhir"]] : []))}${semua.length > 1 && x.status !== "Batal" ? `<p class="nk-ket">Order ini diberi DP ${semua.length} kali, totalnya ${rp(semua.reduce((n, y) => n + y.jumlah, 0))}.</p>` : ""}${x.diNota.length ? `<p class="nk-ket">Dipotong di ${e(x.diNota.join(", "))}.</p>` : x.bayar ? '<p class="nk-ket">Dipotong sendiri di nota berikutnya untuk order ini.</p>' : ""}${x.bayar ? `<div class="dm-rw"><b>Pembayaran</b>${barisBayar(x.bayar)}</div>` : ""}<div class="dm-rw nk-oleh">Diajukan ${e(x.dicatat)}, ${tg(x.tanggal)}${x.disetujui ? ". Disetujui " + e(x.disetujui) : ""}${x.catatan ? `<br>${e(x.catatan)}` : ""}</div>${H.batal && !x.bayar && x.status !== "Batal" ? `<button type="button" class="mn-tt dm-mt" data-nk="bataldp" data-v="${e(x.id)}">Batalkan DP ini</button>` : ""}`,
      (x.status === "Menunggu Persetujuan" && H.setuju ? tb("setujudp", "Setujui", 1, x.id) : "") + (x.status === "Disetujui" && H.bayar ? `<button type="button" class="mn-btn mn-ut" data-nk="bayardp" data-v="${e(x.id)}">Catat pembayaran</button>` : ""));
  },
  bayar: K => {
    const f = K.f, dp = K.untuk === "DP", x = dp ? cariDP(K.id) : cariNota(K.id), sisa = dp ? x.jumlah : x.sisa;
    if (dp && !(K.kasDP && K.kasDP.kas && (!K.kasDP.kas.length || f.pakai === "baru"))) return bingkai("Bayar " + x.nama, `${x.id}, ${rp(sisa)}`, `<div id="nk-kasdp" class="nk-kb">${kasDP(K)}</div>`, K.kasDP && K.kasDP.kas ? tb("simpanbayar", f.pakai ? "Pakai baris ini" : "Catat pembayaran", 1) : "");
    return bingkai("Bayar " + x.nama, `${x.no || x.id}, ${dp ? "" : "sisa "}${rp(sisa)}`, (dp && K.kasDP.kas.length ? `<div id="nk-kasdp" class="nk-kb">${kasDP(K)}</div>` : "") + fl("Jumlah, Rp", inp("jumlah", f.jumlah, `inputmode="numeric"${dp ? " readonly" : ""}`), dp ? "DP dibayar sekaligus." : "Boleh sebagian. Sisanya bisa dibayar nanti.") + (dp ? "" : `<div id="nk-kasbon" class="nk-kb">${kasbonBayar(K)}</div>`) + `<div class="mn-dua">${fl("Tanggal bayar", inp("tanggal", f.tanggal, `type="date" max="${S.data.hariIni}"`))}${fl("Dari rekening", pilihan("akun", f.akun, [["", "Pilih rekening"]].concat(S.data.akun.map(y => [y.kode, y.nama]))))}</div>` +
      `<div class="mn-fl" id="nk-bukti">${buktiBayar(K)}</div><p class="nk-ket">Langsung tercatat di Buku Kas sebagai ongkos subkon untuk order di ${dp ? "DP" : "nota"} ini.${f.kasbon ? " Potongannya tercatat sebagai pengembalian kasbon." : ""}</p>`, tb("simpanbayar", "Catat pembayaran", 1));
  },
  ajukan: K => {
    const f = K.f, P = K.pilihan, x = P && P.find(y => y.line + "|" + y.po === f.pilih); if (!P) return bingkai("Ajukan DP", "", '<p role="status">Memuat order yang bisa diberi DP...</p>', "");
    const kenapa = !x ? "" : x.tanpaTarif.length ? `Isi dulu tarif ${x.tanpaTarif.join(", ")}.` : !x.qty ? `Potongannya belum diterima subkon, ${ribu(x.menunggu)} pcs masih menunggu.` : !x.maks && !bisaLewat(x) ? x.sudah ? `DP untuk order ini sudah ${rp(x.sudah)} (${x.dp.map(y => y.id).join(", ")}), tidak bisa ditambah lagi. Batasnya ${S.data.persenDP}% dari potongan yang sudah diterima${x.bebas < x.batas - x.sudah ? ", dan pekerjaannya hampir habis ditagih" : ""}.${x.bebas > 0 && !hak().lewatDP ? " Di atas itu hanya owner yang bisa menambah, dengan alasan." : ""}` : "Pekerjaannya sudah habis ditagih." : "";
    return bingkai("Ajukan DP", "Dibayar sesudah disetujui owner", P.length ? fl("Subkon dan order", pilihan("pilih", f.pilih, [["", "Pilih"]].concat(P.map(y => [y.line + "|" + y.po, y.nama + ", " + po(y.po)])))) + (x ? kenapa ? `<p class="nk-info">${e(kenapa)}</p>` : total([["Potongan yang diterima", ribu(x.qty) + " pcs"], ["Nilai pekerjaannya", rp(x.nilai)]].concat(x.sudah ? [["DP paling besar", rp(x.batas)]].concat(x.dp.map(y => [`${e(y.id)}, ${e((SEBUT[y.status] || y.status).toLowerCase())}`, "-" + rp(y.jumlah)]), x.bebas < x.batas - x.sudah ? [["Belum ditagih, di luar DP", rp(x.bebas)]] : [], [["Masih bisa", rp(x.maks), "nk-akhir"]]) : [["DP paling besar", rp(x.maks), "nk-akhir"]]).concat(bisaLewat(x) ? [["Dengan alasan, sampai", rp(x.bebas)]] : [])) + fl("Jumlah DP, Rp", inp("jumlah", f.jumlah, 'inputmode="numeric"')) + `<div id="nk-lewat">${lewatDP(x, f)}</div>` + fl("Catatan, boleh kosong", inp("catatan", f.catatan, 'maxlength="300"')) : "") : "<p>Belum ada subkon yang sedang memegang potongan.</p>", x && !kenapa ? tb("simpandp", hak().setuju ? "Simpan dan setujui" : "Ajukan", 1) : "");
  },
  tarif: K => {
    const t = S.data.tarif.find(y => y.id === K.id), f = K.f, s = S.data.subkon.find(y => y.lokasi.toLowerCase() === t.bagian[0].toLowerCase()), beda = t.harga && angka(f.harga) > 0 && angka(f.harga) !== t.harga;
    return bingkai(t.bagian[3] || t.nama, `${s ? s.nama : t.bagian[0]}. ${[t.bagian[2], t.bagian[1]].filter(Boolean).join(", ")}`, fl("Tarif per pcs, Rp", inp("harga", f.harga, 'inputmode="numeric"'), t.harga ? "Sekarang " + rp(t.harga) + (t.sejak ? ", sejak " + tg(t.sejak) : "") + "." : "Berlaku untuk semua setoran pekerjaan ini.") +
      `<div id="nk-cara">${beda ? caraTarif(f, t) : ""}</div>`, tb("simpantarif", "Simpan", 1));
  },
  tandai: K => { const k = semuaKiriman().find(y => y.id === K.id); return bingkai("Sudah dibayar sebelum nota", k ? `${k.sub.nama}, ${judulKiriman(k)} ${ribu(k.pcs)} pcs` : "", fl("ID kas pembayarannya", inp("idKas", K.f.idKas, 'placeholder="KAS..." maxlength="40"'), "Ada di Buku Kas. Boleh kosong kalau tidak ketemu.") + fl("Catatan", inp("catatan", K.f.catatan, 'placeholder="Kapan dan lewat apa dibayarnya" maxlength="300"')) + '<p class="nk-ket">Setorannya tidak ditagih lagi. Uangnya tidak dicatat dua kali.</p>', tb("simpantandai", "Tandai sudah dibayar", 1)); },
  atur: K => bingkai("Aturan nota", "Berlaku untuk nota berikutnya", fl("Perlu persetujuan kalau nota di atas, Rp", inp("batas", K.f.batas, 'inputmode="numeric"')) + fl("Tampilkan setoran mulai", inp("mulai", K.f.mulai, 'type="date"')), tb("simpanatur", "Simpan", 1))
};
/* DP di atas batas 30%: hanya kalau server memberi haknya, dan paling besar senilai pekerjaan yang belum tertutup DP atau nota */
const bisaLewat = x => !!hak().lewatDP && x.bebas > x.maks, lebihDP = x => `Paling besar ${rp(x.bebas)}, senilai pekerjaan yang belum tertutup DP atau nota.`;
const lewatDP = (x, f) => { const n = angka(f.jumlah); return !bisaLewat(x) || !(n > x.maks) ? "" : n > x.bebas ? `<p class="nk-info">${lebihDP(x)}</p>` : `<p class="nk-info">Di atas batas ${S.data.persenDP}%. Semua DP order ini jadi ${rp(x.sudah + n)}, ${Math.round((x.sudah + n) * 100 / x.nilai)}% dari nilai pekerjaannya.</p>` + fl("Alasan di atas batas", inp("alasan", f.alasan, 'maxlength="300"')); };
const totalBuat = N => total([["Ongkos jahit", rp(N.subtotal)]].concat(N.potong ? [["Dikurangi", "-" + rp(N.potong)]] : [], [["Dibayar ke " + e(N.sub.nama), rp(N.total), "nk-akhir"]])) + (N.perlu ? `<p class="nk-info">${hak().setuju ? `Karena ${e(N.perlu)}, nota ini dicatat Anda setujui.` : `Karena ${e(N.perlu)}, nota ini menunggu persetujuan owner sebelum bisa dibayar.`}</p>` : "");
const buktiBayar = K => { const f = K.f, a = S.data.akun.find(y => y.kode === f.akun), wajib = a && a.tunai && angka(f.jumlah) > 500000; return `<span>Foto bukti${wajib ? ", wajib" : ""}</span><label class="mn-btn nk-foto">${ik("foto", 17)}<span>${f.foto ? "Foto siap, " + f.foto.kb + " KB" : K.foto === "jalan" ? "Memperkecil foto..." : "Ambil atau pilih foto"}</span><input type="file" accept="image/*" data-i="foto"></label>${wajib ? "<small>Uang tunai di atas Rp 500.000 harus pakai foto.</small>" : ""}`; };
/* ---------- potong kasbon di kartu bayar (24 Des 2026) ---------- */
/* K.kasbon = jawaban getKasbonSubkon (null = masih dimuat, { galat } = tidak terbaca). K.f.kasbon = null atau { nama, jumlah } yang diisi orangnya; usulan server tidak
   masuk isian sebelum tombolnya ditekan, jadi menutup kartu yang belum disentuh tidak bertanya apa-apa. Jumlah nota tetap yang melunasi nota; yang diserahkan = jumlah - potongan. */
const orangKasbon = K => K.f.kasbon && K.kasbon && (K.kasbon.orang || []).find(y => y.nama === K.f.kasbon.nama);
/** Diisi sisa kasbonnya, paling banyak yang dibayar. Angka yang diketik orangnya tidak ditimpa. */
function isiKasbon(K) { const q = K.f.kasbon, x = orangKasbon(K), n = angka(K.f.jumlah); if (q.jumlah && q.jumlah !== K.kbOto) return; q.jumlah = K.kbOto = x ? ribu(Math.floor(n > 0 ? Math.min(x.sisa, n) : x.sisa)) : ""; }
const serahKasbon = K => {
  const n = angka(K.f.jumlah), q = angka(K.f.kasbon.jumlah), x = orangKasbon(K), a = S.data.akun.find(y => y.kode === K.f.akun), tunai = S.data.akun.find(y => y.tunai); if (!(n > 0) || !(q > 0)) return "";
  if (x && q > x.sisa) return `<p class="nk-info">Sisa kasbonnya tinggal ${rp(x.sisa)}.</p>`; if (q > n) return '<p class="nk-info">Potongannya lebih besar dari yang dibayar.</p>';
  return total([["Dibayar di nota", rp(n)], ["Potong kasbon", "-" + rp(q)], ["Diserahkan", rp(n - q), "nk-akhir"]]) + (n === q && a && !a.tunai && tunai ? `<p class="nk-ket">Tidak ada uang yang ditransfer. Pilih ${e(tunai.nama)}, supaya tidak dicari di e-statement.</p>` : "");
};
const kasbonBayar = K => {
  const B = K.kasbon, q = K.f.kasbon; if (!B) return '<p role="status">Memuat kasbon...</p>'; if (B.galat) return '<p><span>Kasbon belum bisa dibaca. Membayar tanpa potongan tetap bisa.</span><button type="button" class="mn-tt" data-nk="kbulang">Coba lagi</button></p>';
  if (!B.orang.length) return "<p>Tidak ada kasbon yang bisa dipotong.</p>"; const usul = B.orang.find(y => y.nama === B.usul), x = orangKasbon(K);
  if (!q) return usul ? `<p><span>Kasbon ${e(usul.nama)}, sisa <b>${rp(usul.sisa)}</b></span><button type="button" class="mn-btn mn-kc" data-nk="kbbuka">Potong</button></p>` : '<button type="button" class="mn-tt nk-kiri" data-nk="kbbuka">Potong kasbon</button>';
  return `<div class="nk-kbisi"><div class="nk-pj"><b>Potong kasbon</b><button type="button" class="mn-tt" data-nk="kbtutup">Tidak jadi</button></div>${fl("Kasbon atas nama", pilihan("kasbon.nama", q.nama, [["", "Pilih nama"]].concat(B.orang.map(y => [y.nama, y.nama]))))}` +
    (x ? `${fl("Dipotong, Rp", inp("kasbon.jumlah", q.jumlah, 'inputmode="numeric"'), "Sisa kasbon " + rp(x.sisa) + ".")}<div id="nk-serah">${serahKasbon(K)}</div>` : "") + "</div>";
};
/** Dimuat sesudah kartunya terbuka, dan hanya barisnya yang digambar: papan ketik yang sedang dipakai mengisi jumlah tidak tertutup. */
function muatKasbon() {
  const K = S.kartu, s = S, pasang = d => { if (s !== S || S.kartu !== K) return; K.kasbon = d; nskPasang(nskEl_("nk-kasbon"), kasbonBayar(K)); }; pasang(null);
  nskKirim_("getKasbonSubkon", { id: K.id }).then(d => pasang({ orang: d.orang || [], usul: d.usul || "" }), g => pasang({ galat: g.message }));
}
/* ---------- DP yang uangnya mungkin sudah dicatat di Buku Kas (24 Des 2026) ---------- */
/* K.kasDP = jawaban getKasDPSubkon (null = masih dimuat, { galat } = tidak terbaca). Isian lainnya baru digambar sesudah jawabannya datang: ada barisnya = orangnya memilih
   dulu, baris itu atau catat baru, tidak ditebak. K.f.pakai = "" | "baru" | ID Kas. Tidak terbaca = belum bisa dicatat, karena uang yang sama bisa tercatat dua kali. */
const kasDP = K => {
  const B = K.kasDP; if (!B) return '<p role="status">Memeriksa Buku Kas...</p>'; if (B.galat) return '<p><span>Buku Kas belum bisa diperiksa, jadi belum diketahui DP ini sudah tercatat atau belum.</span><button type="button" class="mn-tt" data-nk="kdulang">Coba lagi</button></p>';
  const satu = (v, judul, ket) => `<button type="button" class="dm-peran" data-nk="pakai" data-v="${e(v)}" aria-pressed="${K.f.pakai === v}"><b>${judul}</b><small>${ket}</small></button>`, dipilih = K.f.pakai && K.f.pakai !== "baru";
  return `<div class="nk-pakai"><span class="mn-lbl">Uangnya sudah dicatat di Buku Kas?</span><div class="mn-plh dm-satu">${B.kas.map(t => satu(t.id, `Sudah, ${tg(t.tanggal)} dari ${e(t.akun)}`, e([t.pihak, t.keterangan].filter(Boolean).join(", ")) || "Tanpa keterangan")).join("")}${satu("baru", "Belum, catat baru", "Menambah satu baris di Buku Kas")}</div>${dipilih ? '<p class="nk-ket">Tanggal, rekening, dan buktinya mengikuti baris itu. Buku Kas tidak bertambah.</p>' : ""}</div>`;
};
function muatKasDP() {
  const K = S.kartu, s = S, pasang = d => { if (s !== S || S.kartu !== K) return; K.kasDP = d; nskGambar(); }; K.kasDP = null;
  nskKirim_("getKasDPSubkon", { id: K.id }).then(d => pasang({ kas: d.kas || [] }), g => pasang({ galat: g.message }));
}
const barisBayar = b => `<p class="nk-byr"><span>${tg(b.tanggal)}</span><span>${rp(b.jumlah)}, ${e(b.akun)}${b.status === "Dibatalkan" ? `, <s>dibatalkan</s> ${e(b.alasanBatal)}` : ""}${b.bukti ? `, <a href="${e(b.bukti)}" target="_blank" rel="noopener">bukti</a>` : ""}${b.potongKasbon ? `<small>Potong kasbon ${e(b.namaKasbon)} ${rp(b.potongKasbon)}, diserahkan ${rp(b.jumlah - b.potongKasbon)}</small>` : ""}${b.kasAda ? `<small>Memakai baris Buku Kas yang sudah ada, ${e(b.idKas)}</small>` : ""}<small>${e(b.id)}, dicatat ${e(b.dicatat)}</small>${b.status === "Menunggu kas" ? `<em>Belum masuk Buku Kas.</em> ${hak().bayar ? `<button type="button" class="mn-tt" data-nk="selesaikan" data-v="${e(b.id)}">Selesaikan</button>` : ""}` : ""}${b.status !== "Dibatalkan" && hak().batal ? ` <button type="button" class="mn-tt dm-mt" data-nk="batalbayar" data-v="${e(b.id)}">Batalkan</button>` : ""}</span></p>`;
const caraTarif = (f, t) => `<span class="mn-lbl">Kenapa berubah?</span><div class="mn-plh dm-dua">${[["baru", "Tarif baru", `Sebelum tanggal mulainya tetap ${rp(t.harga)}`], ["salah", "Salah ketik", "Semua yang belum dibuat nota ikut dibetulkan"]].map(c => `<button type="button" class="dm-peran" data-nk="cara" data-v="${c[0]}" aria-pressed="${f.cara === c[0]}"><b>${c[1]}</b><small>${c[2]}</small></button>`).join("")}</div>${f.cara === "baru" ? fl("Mulai berlaku", inp("mulai", f.mulai, `type="date" max="${S.data.hariIni}"`), "Dilihat dari tanggal setornya.") : ""}`;
const kartuTanya = t => `<div class="mn-ov" data-nk="luar"><div class="mn-md dm-tanya" role="alertdialog" aria-modal="true" aria-label="${e(t.judul)}"><header><div><h2>${e(t.judul)}</h2></div></header><div class="mn-bd"><p>${t.isi}</p>${t.alasan === undefined ? "" : fl("Alasannya", `<input data-i="alasan" value="${e(t.alasan)}" maxlength="300" autocomplete="off">`)}</div>${t.psn ? `<p class="mn-psn" role="alert">${e(t.psn)}</p>` : ""}<div class="mn-kaki"><button type="button" class="mn-btn mn-ttp" data-nk="bataltanya"${S.sibuk ? " disabled" : ""}>Tidak jadi</button><button type="button" class="mn-btn mn-ut" data-nk="yatanya"${S.sibuk ? " disabled" : ""}>${S.sibuk ? "Menyimpan..." : t.ya}</button></div></div></div>`;

/* ---------- menggambar ---------- */
/** Hanya kalau isinya berubah: menggambar ulang yang sama menutup papan ketik. */
function nskPasang(el, html) { if (el && el.__nk !== html) { el.innerHTML = html; el.__nk = html; } }
const angkaTab = t => t === "belum" ? semuaKiriman().length : t === "nota" ? S.data.nota.filter(n => SARING[1][2](n) || SARING[2][2](n)).length : t === "dp" ? S.data.dp.filter(x => x.status === "Menunggu Persetujuan" || x.status === "Disetujui").length : S.data.tarif.filter(x => x.perlu).length;
const deretTab = () => `<div class="rjd-tabkartu nk-tab"><div class="rjd-tabkartu-deret" role="tablist" aria-label="Bagian Nota Subkon">${TAB.map(t => { const n = angkaTab(t[0]); return `<button type="button" role="tab" class="${t[0] === S.tab ? "active" : ""}" aria-selected="${t[0] === S.tab}" data-tab="${t[0]}" data-nk="tab" data-v="${t[0]}">${t[1]}${n ? ` <span>${n}</span>` : ""}</button>`; }).join("")}</div></div>`;
function nskGambarLayar() {
  const w = nskEl_("mn-app");
  if (!S.data) { nskPasang(w, S.galat ? `<div class="mn-kartu mn-ksg"><b>Nota subkon belum bisa dimuat</b>${e(S.galat)}<div><button type="button" class="mn-btn mn-ut" data-nk="muat">Coba lagi</button></div></div>` : '<div class="mn-kartu mn-ksg" role="status">Memuat nota subkon...</div>'); return; }
  nskPasang(w, '<div class="mn-jdl"><div><h1>Nota Subkon</h1><p class="mn-lun">Ongkos jahit ke luar, dihitung dari setoran yang sudah diterima</p></div></div>' + deretTab() + S.data.peringatan.map(t => `<p class="nk-info">${e(t)}</p>`).join("") + { belum: tabBelum, nota: tabNota, dp: tabDP, tarif: tabTarif }[S.tab]() + bilah());
  if (typeof rjdTabKartuGeser_ === "function") rjdTabKartuGeser_($(".nk-tab .rjd-tabkartu-deret"));
}
function nskGambarKartu() {
  const w = nskEl_("mn-lapis"), K = S.kartu, kunci = K ? K.kunci + (K.tanya ? "?" : "") : "", sama = w.dataset.k === kunci, g = w.querySelector(".mn-bd"); if (g && K && w.dataset.k === K.kunci) K.y = g.scrollTop;
  nskPasang(w, K && S.data ? K.tanya ? kartuTanya(K.tanya) : KARTU[K.j](K) : ""); w.dataset.k = kunci; const b = w.querySelector(".mn-bd"); if (b && K && !K.tanya && K.y && b.scrollTop !== K.y) b.scrollTop = K.y;
  if (!!K !== terkunci) { terkunci = !!K; document.body.style.overflow = terkunci ? "hidden" : ""; }
  if (K && !sama) { const t = w.querySelector(".mn-ttp"); if (t) t.focus({ preventScroll: true }); }
}
function nskGambar() {
  nskGambarLayar(); nskGambarKartu();
  // satu entri riwayat peramban selama kartunya terbuka: tombol Kembali di HP menutup kartu, bukan meninggalkan halaman
  if (!jejak && S.kartu) try { history.pushState({ nskKartu: 1 }, ""); jejak = true; } catch (x) { /* Kembali meninggalkan halaman */ }
}
function nskKabar(t) { clearTimeout(jam); nskEl_("mn-pesan").innerHTML = t ? `<span>${e(t)}</span>` : ""; if (t) jam = setTimeout(() => nskKabar(""), 5000); }

/* ---------- server ---------- */
function nskTerima(d) { S.data = d; if (!d.nota.some(SARING.find(x => x[0] === S.saring)[2])) S.saring = ""; S.galat = ""; S.waktu = Date.now(); S.urut++; const ada = semuaKiriman().filter(bisaPilih).map(k => k.id); S.pilih = S.pilih.filter(id => ada.includes(id)); }
function nskMuat(diam) {
  const s = S, n = s.urut; if (!diam) { s.galat = ""; nskGambar(); }
  nskKirim_("getNotaSubkon").then(d => { if (s !== S || S.urut !== n || diam && (S.kartu || S.sibuk)) return; const awal = !S.data; nskTerima(d); const id = S.bukaNanti; S.bukaNanti = ""; if (id) dariTautan(id); nskGambar(); if (awal && typeof rjdMasuk_ === "function") rjdMasuk_([...document.querySelectorAll("#mn-app > *")], { akar: "blok" }); },
    g => { if (s !== S || diam) return; S.galat = g.message; nskGambar(); });
}
/** Satu pintu semua tulisan. usai(d) berjalan sesudah isi sheet terkini dari server terpasang; kartu berikutnya ditentukan usai. */
function tulis(rute, tanda, muatan, usai, tanpaKunci) {
  if (S.sibuk) return; const s = S, K = S.kartu, nama = "nota-" + rute, kunci = tanpaKunci ? "" : rjdKunciIsian_(nama, muatan), diTanya = K.tanya; S.sibuk = tanda; K.psn = ""; if (diTanya) diTanya.psn = ""; nskKabar(""); nskGambar();
  nskKirim_(rute, Object.assign(kunci ? { idPermintaan: kunci } : {}, muatan)).then(d => { rjdKunciLepas_(nama); if (s !== S) return; S.sibuk = ""; nskTerima(d); S.kartu = null; usai(d); nskGambar(); },
    g => { if (!g.jaringan) rjdKunciLepas_(nama); if (s !== S) return; S.sibuk = ""; const p = g.jaringan ? g.message + " Tekan lagi; tidak akan tercatat dua kali." : g.message; if (diTanya) diTanya.psn = p; else K.psn = p; nskGambar(); });
}

/* ---------- membuka kartu ---------- */
const buka = (j, id, f, x) => { nskKabar(""); S.kartu = Object.assign({ kunci: j + "|" + (id || "") + "|" + Date.now(), j, id: id || "", f: f || {}, awal: JSON.stringify(f || {}), psn: "", y: 0 }, x); }, tolak = t => { S.kartu.psn = t; };
/** Tautan dari Setoran Hasil: ?setoran=<ID> membuka tab Belum ditagih dengan setoran itu tercentang, atau notanya kalau sudah ada. */
function dariTautan(id) {
  const k = semuaKiriman().find(x => id === x.id || id.indexOf(x.id + "-") === 0), n = S.data.nota.find(x => x.status !== "Batal" && x.baris.some(b => b.id === id || b.id.indexOf(id + "-") === 0)); S.tab = n ? "nota" : "belum";
  if (n) buka("nota", n.id); else if (k && bisaPilih(k) && hak().buat) S.pilih = [k.id]; else nskKabar(k ? "Setoran itu belum bisa dibuat nota." : "Setoran itu tidak ada di daftar yang belum ditagih.");
}
const tanya = (judul, isi, ya, lakukan, denganAlasan) => { S.kartu.tanya = { judul, isi, ya, lakukan, alasan: denganAlasan ? "" : undefined }; };
const batalkan = (judul, isi, ya, rute, muatan, usai) => tanya(judul, isi, ya, t => { const a = t.alasan.trim(); if (a.length < 5) { t.psn = "Tulis dulu alasannya."; return; } tulis(rute, "batal", Object.assign({ alasan: a }, muatan), usai, true); }, true);
function simpanNota(terbitkan) {
  const K = S.kartu, f = K.f; for (const x of f.koreksi) { if (!(angka(x.jumlah) > 0)) return tolak("Isi jumlah koreksinya, atau hapus koreksinya."); if (x.keterangan.trim().length < 5) return tolak("Tulis sebab koreksinya."); }
  const N = nskSusun(K.ids, f.koreksi), lebih = N.perPO.find(p => p.potong > p.subtotal); if (lebih) return tolak("Koreksi untuk " + po(lebih.po) + " lebih besar dari ongkos jahitnya.");
  tulis("simpanNotaSubkon", "simpannota" + (terbitkan ? "terbit" : "draf"), { kiriman: K.ids, koreksi: f.koreksi.map(x => ({ po: x.po || N.perPO[0].po, jumlah: angka(x.jumlah), keterangan: x.keterangan.trim() })), catatan: f.catatan.trim(), terbitkan, total: N.total }, d => { S.pilih = []; S.tab = "nota"; S.saring = ""; buka("nota", d.id); const n = cariNota(d.id); nskKabar(n && n.no ? n.no + " terbit." : "Draf tersimpan."); });
}
function simpanBayar() {
  const K = S.kartu, f = K.f, dp = K.untuk === "DP", x = dp ? cariDP(K.id) : cariNota(K.id), n = angka(f.jumlah), sisa = dp ? x.jumlah : x.sisa, a = S.data.akun.find(y => y.kode === f.akun);
  if (dp && K.kasDP.kas.length && !f.pakai) return tolak("Pilih dulu: uangnya sudah dicatat di Buku Kas, atau belum.");
  if (dp && f.pakai && f.pakai !== "baru") return tulis("bayarNotaSubkon", "simpanbayar", { untuk: "DP", id: K.id, idKas: f.pakai }, () => { buka("dp", K.id); nskKabar(K.id + " tercatat dibayar, memakai baris yang sudah ada di Buku Kas."); });
  if (!(n > 0)) return tolak("Isi jumlah yang dibayar."); if (n > sisa) return tolak("Jumlahnya melebihi sisa, tinggal " + rp(sisa) + "."); if (!f.tanggal || f.tanggal > S.data.hariIni) return tolak("Tanggal bayar paling lambat hari ini."); if (!a) return tolak("Pilih rekeningnya."); if (K.foto === "jalan") return tolak("Fotonya masih diperkecil, tunggu sebentar."); if (a.tunai && n > 500000 && !f.foto) return tolak("Uang tunai di atas Rp 500.000 harus pakai foto bukti.");
  const kb = dp ? null : f.kasbon, q = kb ? angka(kb.jumlah) : 0, o = orangKasbon(K);
  if (kb) { if (!o) return tolak("Pilih kasbon atas nama siapa, atau tekan Tidak jadi."); if (!(q > 0)) return tolak("Isi potongan kasbonnya, atau tekan Tidak jadi."); if (q > o.sisa) return tolak("Sisa kasbon " + o.nama + " tinggal " + rp(o.sisa) + "."); if (q > n) return tolak("Potongan kasbon lebih besar dari yang dibayar."); }
  tulis("bayarNotaSubkon", "simpanbayar", Object.assign({ untuk: dp ? "DP" : "Nota", id: K.id, tanggal: f.tanggal, akun: f.akun, jumlah: n, buktiBase64: f.foto ? f.foto.base64 : "", buktiMime: f.foto ? f.foto.mime : "" }, kb ? { kasbon: { nama: o.nama, jumlah: q } } : {}), d => { buka(dp ? "dp" : "nota", K.id); nskKabar(rp(n) + " tercatat di Buku Kas" + (d.idBayar ? ", " + d.idBayar : "") + "." + (kb ? ` ${rp(q)} di antaranya memotong kasbon ${o.nama}.` : "")); });
}
function simpanTarif() {
  const K = S.kartu, f = K.f, t = S.data.tarif.find(y => y.id === K.id), n = angka(f.harga); if (!(n > 0)) return tolak("Isi tarifnya."); if (n === t.harga) return tolak("Belum ada yang diubah."); if (t.harga && !f.cara) return tolak("Pilih dulu: tarif baru, atau salah ketik."); if (t.harga && f.cara === "baru" && !f.mulai) return tolak("Isi mulai berlakunya.");
  tulis("simpanDataMaster", "simpantarif", Object.assign({ data: "subkon", id: t.id, isi: { harga: String(n) }, dari: t.tanda || "", halaman: "nota-subkon" }, t.harga ? { cara: f.cara } : {}, t.harga && f.cara === "baru" ? { mulai: f.mulai } : {}), () => nskKabar("Tarif " + (t.bagian[3] || t.nama) + " tersimpan."));
}

/* ---------- aksi: data-nk -> yang dikerjakan ---------- */
const formBayar = (untuk, id, n) => buka("bayar", id, { jumlah: ribu(n), tanggal: S.data.hariIni, akun: "", foto: null, kasbon: null, pakai: "" }, { untuk, kasbon: null, kbOto: "", kasDP: null });
const AK = {
  muat: () => { nskMuat(); return false; }, tab: v => { S.tab = v; }, saring: v => { S.saring = v; }, mati: () => { S.mati = !S.mati; }, nota: v => buka("nota", v), dp: v => buka("dp", v), buat: () => buka("buat", "", { koreksi: [], catatan: "" }, { ids: terpilih().map(k => k.id) }),
  tandai: () => buka("tandai", terpilih()[0].id, { idKas: "", catatan: "" }), tarif: v => { const t = S.data.tarif.find(y => y.id === v); buka("tarif", v, { harga: t.harga ? ribu(t.harga) : "", cara: "", mulai: S.data.hariIni }); }, atur: () => buka("atur", "", { batas: ribu(S.data.atur.batas), mulai: S.data.atur.mulai }),
  bayar: v => { formBayar("Nota", v, cariNota(v).sisa); muatKasbon(); }, kbbuka: () => { const K = S.kartu; K.f.kasbon = { nama: K.kasbon.usul, jumlah: "" }; isiKasbon(K); }, kbtutup: () => { S.kartu.f.kasbon = null; }, kbulang: () => { muatKasbon(); return false; }, bayardp: v => { formBayar("DP", v, cariDP(v).jumlah); muatKasDP(); }, kdulang: () => { muatKasDP(); }, pakai: v => { S.kartu.f.pakai = v; }, cara: v => { S.kartu.f.cara = v; }, kortambah: () => { S.kartu.f.koreksi.push({ po: nskSusun(S.kartu.ids, []).perPO[0].po, jumlah: "", keterangan: "" }); }, korhapus: v => { S.kartu.f.koreksi.splice(+v, 1); },
  ajukan: () => { buka("ajukan", "", { pilih: "", jumlah: "", alasan: "", catatan: "" }, { pilihan: null }); const K = S.kartu, s = S; nskKirim_("getPilihanDPSubkon").then(d => { if (s === S && S.kartu === K) { K.pilihan = d.pilihan; nskGambar(); } }, g => { if (s === S && S.kartu === K) { K.pilihan = []; K.psn = g.message; nskGambar(); } }); },
  simpannota: v => simpanNota(v === "terbit"), simpanbayar: simpanBayar, simpantarif: simpanTarif,
  simpandp: () => { const f = S.kartu.f, x = S.kartu.pilihan.find(y => y.line + "|" + y.po === f.pilih), n = angka(f.jumlah); if (!(n > 0)) return tolak("Isi jumlah DP-nya."); const lewat = n > x.maks && n <= x.bebas && bisaLewat(x), alasan = f.alasan.trim(); if (lewat && alasan.length < 5) return tolak("Tulis alasannya, paling sedikit 5 huruf."); if (n > x.maks && !lewat) return tolak(bisaLewat(x) ? lebihDP(x) : x.sudah ? `Tambahannya paling besar ${rp(x.maks)}. Order ini sudah diberi DP ${rp(x.sudah)}.` : "DP paling besar " + rp(x.maks) + "."); tulis("ajukanDPSubkon", "simpandp", Object.assign({ line: x.line, po: x.po, jumlah: n, catatan: f.catatan.trim() }, lewat ? { alasan } : {}), d => { S.tab = "dp"; buka("dp", d.idDP); nskKabar(d.idDP + (hak().setuju ? " disetujui, tinggal dibayar." : " diajukan, menunggu owner.")); }); },
  simpantandai: () => { const f = S.kartu.f, id = S.kartu.id; if (!f.idKas.trim() && f.catatan.trim().length < 5) return tolak("Isi ID kasnya, atau tulis kapan dan lewat apa dibayarnya."); tulis("tandaiSetoranSubkon", "simpantandai", { kiriman: id, idKas: f.idKas.trim(), catatan: f.catatan.trim() }, () => nskKabar("Setoran itu tidak ditagih lagi.")); },
  simpanatur: () => { const f = S.kartu.f, n = angka(f.batas), p = {}; if (!(n > 0) || !f.mulai) return tolak("Isi keduanya."); if (n !== S.data.atur.batas) p.batas = n; if (f.mulai !== S.data.atur.mulai) p.mulai = f.mulai; if (!Object.keys(p).length) return tolak("Belum ada yang diubah."); tulis("aturNotaSubkon", "simpanatur", p, () => nskKabar("Aturannya tersimpan.")); },
  terbitkan: v => tulis("terbitkanNotaSubkon", "terbitkan" + v, { id: v }, d => { buka("nota", v); nskKabar(cariNota(v).no + " terbit."); }, true), setuju: v => tulis("setujuiNotaSubkon", "setuju" + v, { id: v }, () => { buka("nota", v); nskKabar(cariNota(v).no + " disetujui."); }, true), setujudp: v => tulis("setujuiDPSubkon", "setujudp" + v, { id: v }, () => { buka("dp", v); nskKabar(v + " disetujui, tinggal dibayar."); }, true),
  selesaikan: v => { const K = S.kartu; tulis("bayarNotaSubkon", "selesaikan" + v, { selesaikan: v }, () => { buka(K.j, K.id); nskKabar(v + " sudah masuk Buku Kas."); }, true); },
  batalnota: v => { const n = cariNota(v); batalkan(n.no ? "Batalkan " + n.no + "?" : "Buang draf ini?", "Setorannya kembali ke Belum ditagih.", n.no ? "Ya, batalkan" : "Ya, buang", "batalkanNotaSubkon", { id: v }, () => nskKabar((n.no || "Draf") + " dibatalkan.")); },
  hapusnota: v => { const n = cariNota(v), s = n.no || "Draf"; tanya(`Hapus ${n.no || "draf ini"}?`, `${s} hilang dari daftar ini${n.no ? ", dan nomornya tidak dipakai lagi" : ""}. Setorannya tidak berubah.`, "Ya, hapus", () => tulis("hapusNotaSubkon", "hapus" + v, { id: v }, () => nskKabar(s + " dihapus."), true)); },
  batalbayar: v => { const K = S.kartu, b = ((cariNota(K.id) || {}).bayar || [(cariDP(K.id) || {}).bayar]).find(y => y && y.id === v) || {}; batalkan("Batalkan pembayaran " + v + "?", (b.kasAda ? `Baris ${e(b.idKas)} dilepas dari DP ini dan tetap ada di Buku Kas. DP-nya kembali belum dibayar.` : K.j === "dp" ? "Uangnya dicatat kembali di Buku Kas, dan DP-nya kembali belum dibayar." : "Uangnya dicatat kembali di Buku Kas, dan sisa tagihannya bertambah lagi.") + (b.potongKasbon ? ` Kasbon ${e(b.namaKasbon)} bertambah lagi ${rp(b.potongKasbon)}.` : ""), "Ya, batalkan", "batalkanBayarNotaSubkon", { idBayar: v }, () => { buka(K.j, K.id); nskKabar(v + " dibatalkan."); }); }, bataldp: v => batalkan("Batalkan " + v + "?", "DP ini belum dibayar, jadi tidak ada uang yang berubah.", "Ya, batalkan", "batalkanDPSubkon", { id: v }, () => nskKabar(v + " dibatalkan.")),
  urungtandai: v => { S.kartu = { kunci: "urung|" + v, j: "tandai", id: v, f: {}, awal: "{}", psn: "", y: 0, sekali: true }; batalkan("Tagih lagi setoran ini?", "Setorannya kembali ke Belum ditagih.", "Ya, tagih lagi", "tandaiSetoranSubkon", { kiriman: v, batal: true }, () => nskKabar("Setoran itu kembali ke Belum ditagih.")); },
  bataltanya: () => { if (S.kartu.sekali) S.kartu = null; else delete S.kartu.tanya; }, yatanya: () => { const t = S.kartu.tanya; t.lakukan(t); },
  tutup: () => { const K = S.kartu; if (S.sibuk) return false; if (K.tanya) { AK.bataltanya(); return; } const isi = JSON.stringify(Object.assign({}, K.f, { foto: K.f.foto ? 1 : null })), awal = JSON.stringify(Object.assign({}, JSON.parse(K.awal), { foto: null })); if (isi !== awal && !["nota", "dp"].includes(K.j)) tanya("Tutup tanpa menyimpan?", "Yang sudah Anda isi akan hilang.", "Ya, tutup", () => { S.kartu = null; }); else S.kartu = null; },
  luar: (v, t, ev) => { if (ev.target !== t || turun !== t) return false; return AK.tutup(); }   // menyeret pilihan teks keluar dari kartu bukan menutup kartunya
};

/* ---------- pendengar ---------- */
const diSini = t => !!(t && t.closest && t.closest(".nk-app"));
document.addEventListener("pointerdown", ev => { turun = ev.target; }, true);
document.addEventListener("click", ev => {
  if (!diSini(ev.target)) return; const t = ev.target.closest("[data-nk]"); if (!t || t.disabled || S.sibuk && t.dataset.nk !== "muat") return;
  if (S.kartu && t.dataset.nk !== "luar") S.kartu.psn = ""; if (AK[t.dataset.nk](t.dataset.v, t, ev) === false) return;
  const sel = `${S.kartu ? "#mn-lapis" : "#mn-app"} ${t.tagName === "TR" ? ".dm-nm" : ""}[data-nk="${t.dataset.nk}"][data-v="${CSS.escape(t.dataset.v || "")}"]`, kunci = S.kartu && S.kartu.kunci; nskGambar();
  if (!document.contains(t) && kunci === (S.kartu && S.kartu.kunci) && !(S.kartu && S.kartu.tanya)) { const z = $(sel); if (z) z.focus({ preventScroll: true }); }
});
const taruh = (i, v) => { const K = S.kartu, p = i.split("."); if (K.tanya) K.tanya.alasan = v; else if (p[0] === "kor") K.f.koreksi[+p[1]][p[2]] = v; else if (p[0] === "kasbon") K.f.kasbon[p[1]] = v; else K.f[i] = v; };
/** Bagian kartu yang mengikuti ketikan dihitung di tempat. Kartunya TIDAK digambar ulang saat isian ditinggalkan: tombol yang sedang ditekan ikut diganti, dan ketukannya hilang. */
function hitungLagi(K, i) {
  if (K.tanya) return;
  if (K.j === "buat" && /^kor/.test(i)) { const N = nskSusun(K.ids, K.f.koreksi); if (N.sub) { nskPasang(nskEl_("nk-rinci"), N.perPO.map(rinciPO).join("")); nskPasang(nskEl_("nk-total"), totalBuat(N)); } }
  if (K.j === "bayar" && i === "jumlah") { nskPasang(nskEl_("nk-bukti"), buktiBayar(K)); if (K.f.kasbon) { if (K.f.kasbon.jumlah) isiKasbon(K); nskPasang(nskEl_("nk-kasbon"), kasbonBayar(K)); } }
  if (i === "kasbon.jumlah") nskPasang(nskEl_("nk-serah"), serahKasbon(K));
  if (K.j === "ajukan" && i === "jumlah") nskPasang(nskEl_("nk-lewat"), lewatDP(K.pilihan.find(y => y.line + "|" + y.po === K.f.pilih), K.f));
  if (K.j === "tarif" && i === "harga") { const x = S.data.tarif.find(y => y.id === K.id), n = angka(K.f.harga); nskPasang(nskEl_("nk-cara"), x.harga && n > 0 && n !== x.harga ? caraTarif(K.f, x) : ""); }
}
document.addEventListener("input", ev => {
  const t = ev.target, i = t.dataset && t.dataset.i, K = S.kartu; if (!diSini(t) || !i || !K || t.tagName === "SELECT" || t.type === "file") return; taruh(i, t.value);
  if (K.psn) { K.psn = ""; const z = $("#mn-lapis .mn-psn"); if (z) z.remove(); } hitungLagi(K, i);
});
document.addEventListener("change", ev => {
  const t = ev.target; if (!diSini(t)) return;
  if (t.dataset.pilih) {   // satu nota = satu subkon: mencentang subkon lain memulai pilihan baru
    const id = t.dataset.pilih, k = semuaKiriman().find(x => x.id === id), lain = terpilih().some(x => x.sub.id !== k.sub.id); S.pilih = t.checked ? (lain ? [] : S.pilih).concat(id) : S.pilih.filter(x => x !== id); if (lain && t.checked) nskKabar("Satu nota untuk satu subkon. Pilihan sebelumnya dilepas.");
    nskGambar(); const z = $(`[data-pilih="${CSS.escape(id)}"]`); if (z) z.focus({ preventScroll: true }); return;
  }
  const i = t.dataset.i, K = S.kartu; if (!i || !K) return;
  if (i === "foto") { const f = t.files && t.files[0]; if (!f) return; K.psn = ""; K.foto = "jalan"; K.f.foto = null; nskGambar(); nskKecilkanFoto_(f).then(b => { K.foto = ""; K.f.foto = b; if (S.kartu === K) nskGambar(); }, g => { K.foto = ""; K.psn = g.message; if (S.kartu === K) nskGambar(); }); return; }
  if (t.tagName !== "SELECT") { if (/jumlah$|^harga$|^batas$/.test(i) && angka(t.value) > 0) t.value = ribu(angka(t.value)); taruh(i, t.value); return; }
  K.psn = ""; taruh(i, t.value); if (i === "pilih") K.f.jumlah = K.f.alasan = ""; if (i === "kasbon.nama") isiKasbon(K); nskGambar();
});
document.addEventListener("keydown", ev => {
  if (ev.key === "Escape" && S.kartu && !(window.RJD_CARI && window.RJD_CARI.buka)) { if (AK.tutup() !== false) nskGambar(); return; }
});
addEventListener("popstate", () => { if (!jejak) return; jejak = false; if (S.kartu) { if (!S.sibuk) AK.tutup(); nskGambar(); } else history.back(); });
let lb = lebar(); addEventListener("resize", () => { if (lebar() !== lb) { lb = lebar(); if (S.data) nskGambar(); } });
// 22 Des 2026: Koreksi dibuka di tab baru (halaman Produksi); kembali ke sini = daftarnya dimuat ulang, tanpa menunggu 3 menit
document.addEventListener("click", ev => { if (ev.target.closest && ev.target.closest("[data-nk-kor]")) S.waktu = 0; });
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.data && NSK_ID_TOKEN && Date.now() - S.waktu > 180000 && !S.kartu && !S.sibuk) nskMuat(true); });
const layarHp = window.visualViewport, ukur = () => { const w = nskEl_("mn-lapis"); if (w) { w.style.setProperty("--mn-t", Math.round(layarHp.height) + "px"); w.style.setProperty("--mn-y", Math.round(layarHp.offsetTop) + "px"); } }; if (layarHp) { layarHp.addEventListener("resize", ukur); layarHp.addEventListener("scroll", ukur); }

window.nskBuka_ = () => { if (layarHp) ukur(); try { S.bukaNanti = new URLSearchParams(location.search).get("setoran") || ""; } catch (x) { /* tanpa tautan */ } if (!S.data) nskMuat(); else nskGambar(); };
/** Keluar: data orang sebelumnya tidak boleh tertinggal di layar maupun di ingatan halaman. */
window.nskKosongkan_ = () => { S = AWAL(); nskKabar(""); nskGambarKartu(); nskEl_("mn-app").innerHTML = ""; nskEl_("mn-app").__nk = ""; };
})();

(function () {
  const mulai = function () { nskPasangKerangka_(); NSK_ID_TOKEN = nskBacaSesi_(); if (NSK_ID_TOKEN) nskMulai(); else nskTampilLogin_(""); };
  if (typeof rjdSaatDomSiap_ === "function") rjdSaatDomSiap_(mulai); else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mulai); else mulai();
})();
