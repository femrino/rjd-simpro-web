/**
 * simpro-portal-karyawan.js -- halaman /p/portal-karyawan.html: karyawan melihat datanya sendiri dari HP (2 Jan 2027, rancangan yang disetujui Femri, tahap 2).
 * Masuk dengan nomor karyawan dan PIN, tanpa Google. Tab Saya (pengumuman, yang belum lengkap, periode ini, libur dan gajian, data kerja, aturan), Hasil (pcs per hari per proses, tanpa rupiah), dan Kehadiran.
 * Upah, slip, kasbon, pengajuan, dan skill belum ada di sini.
 * Butuh gs yang memuat portal-karyawan.js (rute pky*). Isinya selalu dari server: repo web ini publik, jadi tidak ada nama, nomor, atau isi dokumen di berkas ini.
 *
 * Yang tersimpan di HP hanya tanda masuknya (localStorage "pky_sesi", 30 hari). Datanya tidak: HP sering dipakai bergantian, dan yang sudah keluar tidak boleh meninggalkan apa-apa.
 * PIN dari admin hanya membuka layar Buat PIN. Salah lima kali terkunci 15 menit, dihitung server bersama laporan harian (isi-laporan.js).
 * Isi dokumen digambar dkGambar_ (simpro-isi-dokumen.js, dimuat lebih dulu). Alamatnya: #hasil, #kehadiran, dan #DK-... untuk dokumen yang dibuka, supaya tombol Kembali di HP menutup dokumennya, bukan halamannya.
 */
(function () {
"use strict";
const API = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";
const e = s => String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"), $ = s => document.querySelector(s);
const BL = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"], HR = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"], HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const utc = t => new Date(t + "T00:00:00Z"), tgl = t => `${+t.slice(8, 10)} ${BL[t.slice(5, 7) - 1]}`, tglT = t => tgl(t) + " " + t.slice(0, 4), geser = (t, n) => new Date(utc(t).getTime() + n * 864e5).toISOString().slice(0, 10), jam = m => `${String(Math.floor(m / 60)).padStart(2, "0")}.${String(m % 60).padStart(2, "0")}`;
const idBaru = () => "pk-" + Date.now().toString(36) + "-" + Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, "0")).join("");

// ---------------------------------------------------------------- tanda masuk
let ingat = "";   // dipakai kalau HP-nya menolak menyimpan (mode penyamaran): tetap masuk selama halamannya terbuka
const sesi = {
  baca() { try { return localStorage.getItem("pky_sesi") || ingat; } catch (x) { return ingat; } },
  tulis(t) { ingat = ""; try { localStorage.setItem("pky_sesi", t); } catch (x) { ingat = t; } },
  buang() { ingat = ""; try { localStorage.removeItem("pky_sesi"); } catch (x) { /* sama */ } }
};

/** Laporan harian menyimpan tanda masuknya sendiri (op_sesi, simpro-isi-laporan.js). Di HP yang dipakai bergantian: keluar dari sini mengeluarkan orang yang SAMA dari sana (punya = true), dan membuka laporan harian dari sini tidak boleh
 *  masuk sebagai orang LAIN (punya = false). Tanda portal yang habis sendiri tidak ikut mengeluarkan dari sana: mungkin ada isian yang sedang diketik. Tanpa ini orang kedua mengisi laporan atas nama orang pertama. Orangnya dikenali dari ID PIN, yang sama di kedua tanda. */
const idPin = t => (/^(?:op|pky)\.\d+\.(PIN-[^.]+)\./.exec(t || "") || [])[1] || "";
function pkyLepasLaporan(punya) { try { const o = localStorage.getItem("op_sesi"); if (o && (idPin(o) === idPin(sesi.baca())) === punya) ["op_sesi", "op_nama"].forEach(k => localStorage.removeItem(k)); } catch (x) { /* HP-nya menolak menyimpan: memang tidak ada yang tertinggal */ } }

// ---------------------------------------------------------------- server
/** Google kadang menjawab tanpa izin lintas-asal padahal permintaannya sudah dikerjakan (simpro-global.js, pembungkus fetch): yang hanya membaca diulang dua kali, yang masuk dan mengganti PIN tidak pernah. */
function pkyKirim(aksi, payload, token) {
  const tembak = () => fetch(API, { method: "POST", body: JSON.stringify({ action: aksi, payload: payload || {}, tokenKaryawan: token || "" }) }).then(r => r.text()), lagi = ms => () => new Promise(y => setTimeout(y, ms)).then(tembak);
  let p = tembak(); if (!/^pky(Masuk|Ganti)$/.test(aksi)) p = p.then(null, lagi(1500)).then(null, lagi(3000));
  return p.then(null, () => { const g = new Error("Sambungan terputus. Periksa internetmu, lalu coba lagi."); g.putus = true; throw g; }).then(t => {
    let d; try { d = JSON.parse(t); } catch (x) { throw new Error("Jawaban server tidak terbaca. Coba lagi sebentar."); }
    if (!d || !d.success) { const g = new Error((d && d.error) || "Ditolak server."); g.habis = !!(d && d.pkyHabis); throw g; } return d;
  });
}

// ---------------------------------------------------------------- keadaan
/** Laporan yang belum ada baru disebut kurang sesudah sekian hari. Terukur 2 Jan 2027: 95% masuk di hari yang sama atau besok paginya, sisanya menyusul 2 sampai 6 hari. */
const SUSUL = 3, hariLalu = (t, H) => Math.round((utc(H.hariIni) - utc(t)) / 864e5), angka = n => n.toLocaleString("id-ID");
/* md: masuk | pin | isi. Di layar pin: G = { token sementara dari PIN admin, n, oleh, tgl } atau null kalau mengganti dari dalam. H = kehadiran dan hasil kerja per periode, "" = yang sedang berjalan; HM = yang sedang diminta, HG = sebab gagalnya: isi lama di H tetap ada sampai gantinya datang. usang = pembaruan terakhir gagal. tk = tanda masuk yang dipakai isi ini. I = isi dokumen yang sudah dibuka. muat = kapan terakhir dimuat, 0 = harus dimuat lagi. */
const AWAL = () => ({ md: "masuk", pesan: "", galat: "", sibuk: false, nomor: "", lihat: false, G: null, idp: "", pinp: "", D: null, per: "", H: {}, HM: {}, HG: {}, usang: false, tk: "", I: {}, IG: {}, semua: false, kabar: "", sesi: 0, muat: 0 });
let S = AWAL();
function pkyMulai() { const n = S.sesi + 1; S = AWAL(); S.sesi = n; S.tk = sesi.baca(); if (!S.tk) return pkyGambar(); S.md = "isi"; pkyGambar(); pkyMuat(); }
function pkyKeluar(pesan) { sesi.buang(); const n = S.sesi + 1, no = S.nomor; S = AWAL(); S.sesi = n; S.nomor = no; S.pesan = pesan || ""; pkyAlamat("", true); pkyGambar(); }
/** Galat yang berarti tandanya tidak berlaku lagi mengembalikan ke layar masuk beserta sebabnya. -> true kalau begitu. */
const habis = g => { if (g.habis) pkyKeluar(g.message); return g.habis; };
function pkyMuat() {
  const n = S.sesi; S.galat = ""; S.muat = Date.now(); pkyGambar();
  pkyKirim("pkyBuka", {}, sesi.baca()).then(d => { if (n !== S.sesi) return; S.D = d; pkyGambar(); pkyPeriksa(); pkyBukaDok(); }, g => { if (n !== S.sesi || habis(g)) return; S.galat = g.message; pkyGambar(); });
  pkyHadir("");
}
/**
 * Halaman yang ditinggal lalu dilihat lagi. Chrome memulihkan halaman apa adanya waktu Kembali ditekan (pulih = true), dan tab di HP bisa terbuka berhari-hari: tanpa ini orang yang baru saja mengisi laporan tetap membaca "laporannya belum masuk".
 * Diminta lagi kalau dipulihkan, sudah lima menit, harinya berganti, atau baru dari laporan harian. Yang sedang mengetik PIN tidak diganggu. Isi yang sudah tampil TIDAK dikosongkan dulu: di tempat tanpa sinyal yang lama masih terbaca, dan
 * dokumen yang sedang dibaca tidak melompat. Chrome mengirim visibilitychange lalu pageshow untuk satu kali Kembali, jadi yang kedua dilewati (dua detik).
 */
function pkySegar(pulih) {
  if (S.md === "pin") return; if (sesi.baca() !== S.tk) return pkyMulai(); if (S.md !== "isi" || (Date.now() - S.muat < (pulih ? 2e3 : 3e5) && new Date(S.muat).toDateString() === new Date().toDateString())) return;
  if (!S.D) return pkyMuat(); const n = S.sesi, per = S.per, H = {}; ["", per, S.D.periksa].concat(S.H[""] ? S.H[""].periode : []).forEach(k => { if (S.H[k]) H[k] = S.H[k]; }); S.H = H; S.muat = Date.now(); S.usang = false;
  pkyKirim("pkyBuka", {}, sesi.baca()).then(d => { if (n !== S.sesi) return; S.D = d; pkyGambar(); if (d.periksa) pkyHadir(d.periksa, true); }, g => { if (n !== S.sesi || habis(g)) return; pkyUsang(); });
  pkyHadir("", true); if (per) pkyHadir(per, true);
}
/** Gagal memperbarui: yang lama tetap tampil dan disebut lama; dicoba lagi begitu layarnya dilihat lagi. */
function pkyUsang() { S.usang = true; S.muat = 0; pkyGambar(); }
/** Periode yang sudah tutup tetapi belum gajian ikut diperiksa di halaman depan: itu saat terakhir membetulkannya. */
function pkyPeriksa() { const p = S.D && S.D.periksa; if (p && !S.H[p]) pkyHadir(p); }
/** diam = memperbarui yang sudah tampil: gagalnya tidak mengganti isinya. */
function pkyHadir(per, diam) {
  const n = S.sesi; if (S.HM[per]) return; S.HM[per] = true; delete S.HG[per]; if (!diam) pkyGambar();
  pkyKirim("pkyHadir", per ? { periode: per } : {}, sesi.baca()).then(d => { if (n !== S.sesi) return; delete S.HM[per]; delete S.HG[d.periode]; S.H[per] = S.H[d.periode] = d; if (S.H[""] && S.H[""].periode === d.periode) S.H[""] = d; pkyGambar(); }, g => { if (n !== S.sesi || habis(g)) return; delete S.HM[per]; if (diam && S.H[per]) return pkyUsang(); S.HG[per] = g.message; pkyGambar(); });
}

// ---------------------------------------------------------------- alamat
const tujuan = () => { let h = ""; try { h = decodeURIComponent(location.hash.slice(1)); } catch (x) { /* alamat rusak = halaman depan */ } return h; }, tab = () => ({ kehadiran: "hadir", hasil: "hasil" })[tujuan()] || "saya", dokId = () => /^DK-/.test(tujuan()) ? tujuan() : "";
/** Tanda pky = di belakang entri ini ada halaman portal, jadi boleh history.back(). Entri yang DIGANTI mempertahankan tandanya: portal yang dibuka langsung di #hasil lalu pindah tab tidak punya apa-apa di belakangnya. */
function pkyAlamat(h, ganti) { const a = location.pathname + location.search + (h ? "#" + h : ""); if (h === tujuan()) return; try { history[ganti ? "replaceState" : "pushState"](ganti ? history.state : { pky: 1 }, "", a); } catch (x) { location.hash = h; } }
function pkyKe(h, ganti) { pkyAlamat(h, ganti); S.kabar = ""; pkyGambar(); pkyBukaDok(); scrollTo({ top: 0, behavior: "instant" }); }
function pkyBukaDok() {
  const id = dokId(), n = S.sesi; if (!id || S.md !== "isi" || !S.D || S.I[id]) return; S.I[id] = "muat"; delete S.IG[id]; pkyGambar();
  pkyKirim("pkyDokumen", { id: id }, sesi.baca()).then(d => { if (n !== S.sesi) return; S.I[id] = d; pkyGambar(); }, g => { if (n !== S.sesi || habis(g)) return; delete S.I[id]; S.IG[id] = g.message; pkyGambar(); });
}

// ---------------------------------------------------------------- layar masuk dan layar PIN
const galat = t => t ? `<p class="pky-gl" role="alert">${e(t)}</p>` : "", lagi = (t, aksi) => `<div class="pky-gl" role="alert"><p>${e(t)}</p><button type="button" class="pky-tb" data-pky="${aksi}">Coba lagi</button></div>`;
const kPin = (id, label, otomatis) => `<div class="pky-is"><label for="${id}">${label}</label><input class="pky-pin${S.lihat ? " pky-lihat" : ""}" id="${id}" inputmode="numeric" maxlength="6" autocomplete="off" autocorrect="off" spellcheck="false"${otomatis ? " autofocus" : ""}></div>`;
const tLihat = () => `<button type="button" class="pky-tl" data-pky="lihat" aria-pressed="${S.lihat}">${S.lihat ? "Sembunyikan PIN" : "Lihat PIN yang kuketik"}</button>`, tUtama = (biasa, sibuk) => `<button class="pky-ut"${S.sibuk ? " disabled" : ""}>${S.sibuk ? sibuk : biasa}</button>`;
function pkyLMasuk() {
  return `<form class="pky-mk" id="pky-masuk" novalidate><h1>Portal karyawan</h1><p>Lihat hasil kerja, absen, dan pengumuman.</p>${galat(S.pesan)}<div class="pky-is"><label for="pky-no">Nomor karyawan</label><input id="pky-no" inputmode="tel" maxlength="30" autocomplete="off" value="${e(S.nomor)}"><small>Cukup angkanya. Tertulis di kartu absenmu.</small></div>${kPin("pky-pin", "PIN")}${tLihat()}${tUtama("Masuk", "Sebentar")}
    <p class="pky-kc">Lupa PIN? Minta PIN baru ke admin. Salah lima kali, terkunci 15 menit.</p></form>`;
}
function pkyLPin() {
  const G = S.G; return `<form class="pky-mk" id="pky-ganti" novalidate><h1>${G ? "Buat PIN-mu sendiri" : "Ganti PIN"}</h1><p>${G ? `Halo, ${e(G.n)}. PIN dari admin hanya untuk masuk pertama kali. Sesudah diganti, hanya kamu yang tahu PIN-nya.` : "HP lain yang masih masuk dengan PIN lama akan keluar."}</p>${galat(S.pesan)}${G ? "" : kPin("pky-lama", "PIN sekarang")}${kPin("pky-baru", "PIN baru, 6 angka")}${kPin("pky-ulang", "Ketik sekali lagi")}${tLihat()}${tUtama("Simpan PIN", "Menyimpan")}
    ${G ? "" : '<button type="button" class="pky-tb pky-pn" data-pky="batal">Batal</button>'}<p class="pky-kc">PIN ini juga dipakai untuk mengisi laporan harian. Jangan pakai tanggal lahir, dan jangan beri tahu siapa pun, termasuk admin.</p>
    ${G ? `<p class="pky-kc">Yang disimpan RJD di sini: data kerja dan absenmu, untuk mengatur kerja dan menghitung upah. Hanya kamu dan pengurus RJD yang berhak yang bisa melihatnya.</p>${G.oleh ? `<p class="pky-kc">PIN sementaranya dibuat ${e(G.oleh)}, ${tglT(G.tgl)}.</p>` : ""}` : ""}</form>`;
}
function pkyMasuk() {
  const no = $("#pky-no").value.trim(), pin = $("#pky-pin").value.trim(), n = S.sesi; if (S.sibuk) return; S.nomor = no; const salah = (t, id) => { S.pesan = t; pkyGambar(); $(id).focus(); };
  if (!no) return salah("Isi dulu nomor karyawanmu.", "#pky-no"); if (!/^\d{6}$/.test(pin)) return salah("PIN terdiri dari 6 angka.", "#pky-pin"); S.sibuk = true; S.pesan = ""; pkyGambar();
  pkyKirim("pkyMasuk", { nomor: no, pin: pin }).then(d => { if (n !== S.sesi) return; S.sibuk = false; S.lihat = false; if (d.ganti) { S.G = { token: d.ganti, n: d.n, oleh: d.oleh, tgl: d.tgl }; S.md = "pin"; pkyGambar(); return; } sesi.tulis(d.token); S.tk = sesi.baca(); S.md = "isi"; S.D = d; S.muat = Date.now(); pkyGambar(); pkyHadir(""); pkyPeriksa(); pkyBukaDok(); scrollTo(0, 0); },
    g => { if (n !== S.sesi) return; S.sibuk = false; if (!g.putus) $("#pky-pin").value = ""; salah(g.message, "#pky-pin"); });
}
function pkyGantiPin() {
  const b = $("#pky-baru").value.trim(), u = $("#pky-ulang").value.trim(), l = $("#pky-lama"), lama = l ? l.value.trim() : "", n = S.sesi, dalam = !S.G; if (S.sibuk) return; const salah = (t, id) => { S.pesan = t; pkyGambar(); $(id).focus(); };
  if (l && !/^\d{6}$/.test(lama)) return salah("Ketik dulu PIN-mu yang sekarang, 6 angka.", "#pky-lama"); if (!/^\d{6}$/.test(b)) return salah("PIN baru terdiri dari 6 angka.", "#pky-baru"); if (b !== u) return salah("Dua PIN barunya belum sama. Ketik lagi.", "#pky-ulang");
  if (S.pinp !== b) { S.pinp = b; S.idp = idBaru(); } S.sibuk = true; S.pesan = ""; pkyGambar();   // PIN yang sama dikirim ulang dengan tanda yang sama: server mengenalinya dan tidak menggantinya dua kali
  pkyKirim("pkyGanti", dalam ? { idPermintaan: S.idp, pin: b, lama: lama } : { idPermintaan: S.idp, pin: b }, dalam ? sesi.baca() : S.G.token).then(d => { if (n !== S.sesi) return; sesi.tulis(d.token); S.tk = sesi.baca(); S.sibuk = S.lihat = false; S.G = null; S.idp = S.pinp = ""; S.md = "isi"; S.kabar = dalam ? "PIN-mu sudah diganti." : "PIN-mu tersimpan. HP ini tetap masuk selama 30 hari."; pkyGambar(); scrollTo(0, 0); if (!S.D) pkyMuat(); },
    g => { if (n !== S.sesi || habis(g)) return; S.sibuk = false; if (!g.putus) { const k = l && /lama/i.test(g.message) ? ["#pky-lama"] : ["#pky-baru", "#pky-ulang"]; k.forEach(x => { $(x).value = ""; }); return salah(g.message, k[0]); } salah(g.message, "#pky-baru"); });
}

// ---------------------------------------------------------------- Saya
const dl = a => `<dl>${a.map(x => `<dt>${x[0]}</dt><dd${x[2] ? ' class="pky-ksg"' : ""}>${e(x[1])}</dd>`).join("")}</dl>`, ada = (label, v, kosong) => [label, v || kosong || "belum diisi", !v];
const masa = m => m[0] || m[1] ? [m[0] ? m[0] + " tahun" : "", m[1] ? m[1] + " bulan" : ""].filter(Boolean).join(" ") : "belum sebulan";
const barisDok = d => `<button type="button" class="pky-dk" data-pky="dok" data-v="${e(d.id)}"><b>${e(d.j)}</b>${d.r ? `<span>${e(d.r)}</span>` : ""}<small>${d.m > S.D.hariIni ? "Mulai berlaku " : ""}${tglT(d.m)}</small></button>`;
function pkyAngka(H, hadirDulu) {
  const iz = [["i", "izin"], ["k", "sakit"], ["c", "cuti"]].map(x => [H.hari.filter(h => h[0] === x[0]).length, x[1]]).filter(x => x[0]).map(x => x.join(" ")).join(", "), a = `<div><b>${H.masuk}</b><span>hari masuk${!hadirDulu && iz ? ", " + iz : ""}</span></div>`, b = H.jam === null ? "" : `<div><b>${H.tepat}</b><span>hari tepat waktu</span></div>`;
  return `<div class="pky-ak">${hadirDulu ? a + b : b + a}</div>`;
}
/** Yang perlu dibetulkan di satu periode -> [[tanggal, keterangan]]: absen pulang yang kosong, dan hari masuk yang laporannya tidak kunjung ada. */
function pkyKurang(H) {
  const a = {}, taruh = (i, t) => { (a[i] = a[i] || []).push(t); }; if (!H || !H.hari) return []; H.hari.forEach((h, i) => { if (h.length > 1 && h[2] === null) taruh(i, "pulang belum tercatat"); });
  H.belum.forEach(i => { if (hariLalu(geser(H.dari, i), H) >= SUSUL) taruh(i, "belum ada laporan"); }); return Object.keys(a).map(i => [geser(H.dari, +i), a[i].join(", ")]);
}
const pkyButa = k => !!S.H[k] && S.H[k].hasil === null;   // kehadirannya terbaca, laporan hariannya tidak
/** Kartunya tidak ada = semuanya lengkap, jadi yang masih diperiksa dan yang gagal diperiksa harus disebut. */
function pkyLKurang() {
  const p = S.D.periksa, a = pkyKurang(S.H[""]).concat(p ? pkyKurang(S.H[p]) : []).sort((x, y) => x[0] < y[0] ? 1 : -1), buta = [""].concat(p || []).filter(pkyButa), muat = (p && !S.H[p] && S.HM[p]) || buta.some(k => S.HM[k]), g = muat ? "" : buta.map(k => S.HG[k]).filter(Boolean)[0] || (p && !S.H[p] && S.HG[p]) || (buta.length ? "Laporan harianmu belum bisa diperiksa sekarang." : ""); if (!a.length && !g && !muat) return "";
  const tampil = S.semua ? a : a.slice(0, 7);
  return `<div class="pky-kt" id="pky-kurang"><h2>Belum lengkap</h2>${g ? lagi(g, "periksaLagi") : ""}${muat ? '<p class="pky-rd pky-tg">${buta.length ? "Memeriksa laporan harianmu" : "Memeriksa periode yang belum gajian"}</p>' : ""}${a.length ? `<div class="pky-br">${tampil.map(x => `<div><b>${hariTgl(x[0])}</b><span>${x[1]}</span></div>`).join("")}</div>${a.length > tampil.length ? `<button type="button" class="pky-tb pky-pn" data-pky="semua">Tampilkan ${a.length - tampil.length} hari lagi</button>` : ""}<p class="pky-rd pky-sl">Beri tahu kepala line atau admin sebelum gajinya dihitung.</p>` : ""}</div>`;
}
const hariTgl = t => HR[utc(t).getUTCDay()] + " " + tgl(t);
function pkyLTanggal() {
  const D = S.D, L = D.libur, kata = { l: "libur", m: "tetap masuk", "": "tanggal merah" }, besar = t => t.charAt(0).toUpperCase() + t.slice(1);
  return `<div class="pky-kt" id="pky-tgl"><h2>Gajian dan libur</h2><div class="pky-br">${D.gajian.map(x => `<div><b>Sekitar ${tgl(x[2])}</b><span>Gajian untuk kerja ${tgl(x[0])} sampai ${tgl(x[1])}</span></div>`).join("")}${(L || []).map(x => `<div><b>${hariTgl(x[0])}${x[1] > x[0] ? " sampai " + tgl(x[1]) : ""}</b><span>${x[2] ? e(x[2]) + ", " + kata[x[3]] : besar(kata[x[3]])}</span></div>`).join("")}</div>${L ? "" : '<p class="pky-rd pky-sl">Hari liburnya belum bisa dibaca.</p>'}${(L || []).some(x => !x[3]) ? '<p class="pky-rd pky-sl">Tanggal merah belum tentu libur. Tunggu pengumumannya.</p>' : ""}</div>`;
}
function pkyLSaya() {
  const s = S.D.saya, p = S.D.dok.filter(d => d.um), a = S.D.dok.filter(d => !d.um), H = S.H[""];
  return `<div class="pky-kt"><h2>Pengumuman</h2>${p.map(barisDok).join("") || '<p class="pky-rd">Belum ada pengumuman.</p>'}</div>` + pkyLKurang() +
    `<div class="pky-kt" id="pky-ini"><h2>Periode ini${H && H.dari ? ", sejak " + tgl(H.dari) : ""}</h2>${H && H.hari ? pkyAngka(H, true) : S.HG[""] ? lagi(S.HG[""], "hadirLagi") : '<p class="pky-rd pky-tg">Memuat absenmu</p>'}</div>` + pkyLTanggal() +
    `<div class="pky-kt"><h2>Data kerja</h2>${dl([ada("Nomor", s.no), ada("Jabatan", s.jb, s.jb === null ? "belum terbaca" : ""), ada("Bagian", s.d), ada("Lokasi", s.l), ada("Tanggal masuk", s.m && tglT(s.m)), ...(s.mk ? [["Masa kerja", masa(s.mk)]] : [])])}<p class="pky-rd pky-sl">Ada yang salah atau kosong? Beri tahu admin.</p></div>` +
    (a.length ? `<div class="pky-kt"><h2>Aturan dan informasi</h2>${a.map(barisDok).join("")}</div>` : "");
}

/** Masih berjalan, atau baru tutup kemarin (tanggal 26 yang dibuka lebih dulu masih periode yang lama). */
const jalan = H => H.sampai >= geser(H.hariIni, -1);

// ---------------------------------------------------------------- Kehadiran
/* keadaan dari server -> [kelas kotaknya, tulisan di kotak ("" = jam masuknya), tulisan di daftar]. Artinya di kepala pkyHadir_ (portal-karyawan.js) */
const K = { t: ["tepat", "", ""], w: ["lewat", "", "lewat"], p: ["biasa", "", "jam kerjanya terlalu pendek"], s: ["biasa", "", ""], h: ["biasa", "", ""], i: ["izin", "izin", "izin"], k: ["izin", "sakit", "sakit"], c: ["izin", "cuti", "cuti"], n: ["alpa", "alpa", "tanpa kabar"], x: ["tanpa", "?", "belum ada absen"], l: ["libur", "libur", ""], "-": ["nanti", "", ""] };
function pkyKotak(t, h, utuh) { const k = K[h[0]], m = h[1] === undefined ? "" : jam(h[1]), baca = `${HARI[utc(t).getUTCDay()]} ${tgl(t)}: ${m ? "masuk " + m + (h[0] === "t" ? ", tepat waktu" : k[2] ? ", " + k[2] : "") : k[2] || k[1] || (t <= utuh ? "tidak dihitung" : "belum terbaca")}`; return `<div class="pky-${k[0]}" role="img" aria-label="${baca}"><u>${+t.slice(8)}</u>${m || k[1] || ""}</div>`; }
/** Selagi periodenya belum ada isinya: sedang dimuat, atau sebab gagalnya. "" = sudah ada. Pilihan periodenya tetap ada, supaya yang gagal bisa ditinggal. */
const pkyTunggu = apa => S.H[S.per] ? "" : S.HG[S.per] ? `<div class="pky-kt">${pkyPilihDari(S.per)}${lagi(S.HG[S.per], "hadirLagi")}</div>` : `<div class="pky-kt">${pkyPilihDari(S.per)}<p class="pky-rd pky-tg">Memuat ${apa}</p></div>`;
const geserPer = (x, n) => { const d = utc(x + "-15"); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); }, rentang = x => [geserPer(x, -1) + "-26", x + "-25"];   // periode gaji: tanggal 26 sampai 25
const pkyPilihDari = x => { const b = S.D.batas; return x && b ? pkyPilih({ dari: rentang(x)[0], sampai: rentang(x)[1], sebelum: x > b[0] ? geserPer(x, -1) : "", sesudah: x < b[1] ? geserPer(x, 1) : "" }) : ""; };
function pkyPilih(H) {
  const ganti = (v, kiri) => `<button type="button" class="pky-gs" data-pky="periode" data-arah="${kiri ? "kiri" : "kanan"}" data-v="${v}" aria-label="Periode ${kiri ? "sebelumnya" : "sesudahnya"}${v ? ", " + rentang(v).map(tgl).join(" sampai ") : ""}"${v ? "" : " disabled"}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${kiri ? "m15 6-6 6 6 6" : "m9 6 6 6-6 6"}"/></svg></button>`;
  return `<div class="pky-pr">${ganti(H.sebelum, true)}<h2>${tgl(H.dari)} sampai ${tgl(H.sampai)}</h2>${ganti(H.sesudah)}</div>`;
}
function pkyLHadir() {
  const H = S.H[S.per], tunggu = pkyTunggu("absenmu"); if (tunggu) return tunggu;
  const hari = H.hari.map((h, i) => [geser(H.dari, i), h]), depan = (utc(H.dari).getUTCDay() + 6) % 7, ada_ = x => H.hari.some(h => x.includes(h[0]));
  const warna = [H.jam !== null && ["tepat", "tepat waktu, sampai " + jam(H.jam)], ada_("w") && ["lewat", "lewat"], ada_("psh") && ["biasa", H.jam === null ? "masuk" : "masuk, tanpa hitungan tepat waktu"], ada_("ikc") && ["izin", ["ikc".split("").filter(x => ada_(x)).map(x => K[x][1]).join(", ")]], ada_("n") && ["alpa", "alpa, tanpa kabar"], ada_("x") && ["tanpa", "belum ada absen"]].filter(Boolean);
  const isi = hari.filter(x => x[1].length > 1 || "ikcnx".includes(x[1][0])).reverse(), tampil = S.semua ? isi : isi.slice(0, 7);
  return `<div class="pky-kt">${pkyAngka(H, false)}${H.jam === null ? '<p class="pky-rd pky-sl">Tepat waktu belum dihitung di periode ini.</p>' : ""}</div>` +
    `<div class="pky-kt">${pkyPilih(H)}<div class="pky-kal">${HR.slice(1).concat(HR[0]).map(x => `<b>${x}</b>`).join("")}${"<i></i>".repeat(depan)}${hari.map(x => pkyKotak(x[0], x[1], H.utuh)).join("")}</div><div class="pky-wn">${warna.map(w => `<span><i class="pky-${w[0]}"></i>${w[1]}</span>`).join("")}</div></div>` +
    (isi.length ? `<div class="pky-kt pky-hr">${tampil.map(x => { const h = x[1], k = K[h[0]]; return `<div><b>${hariTgl(x[0])}</b><span>${h.length > 1 ? `${jam(h[1])} ${h[2] === null ? "masuk, pulang belum tercatat" : "sampai " + jam(h[2])}` : k[2]}${h.length > 1 && k[2] && h[0] !== "w" ? `<small>${k[2]}</small>` : ""}</span></div>`; }).join("")}${isi.length > tampil.length ? `<button type="button" class="pky-tb pky-pn" data-pky="semua">Tampilkan ${isi.length - tampil.length} hari lagi</button>` : ""}</div>` : "") +
    `<p class="pky-rd pky-bw">${H.utuh && H.utuh < H.sampai ? `Terbaca sampai ${tgl(H.utuh)}. ` : ""}${jalan(H) ? "Absen hari ini terlihat besok siang. " : ""}Ada jam yang salah atau kosong padahal kamu masuk? Beri tahu admin.</p>`;
}

// ---------------------------------------------------------------- Hasil
const pkyWarna = (b, w) => w.length > 1 ? `${e(b)}: ${w.map(x => `${e(x[0] || "tanpa warna")} ${angka(x[1])}`).join(", ")}` : e([b, w.length ? w[0][0] : ""].filter(Boolean).join(", "));
function pkyLHasil() {
  const H = S.H[S.per], tunggu = pkyTunggu("hasil kerjamu"); if (tunggu) return tunggu; if (!H.hasil) return `<div class="pky-kt">${pkyPilih(H)}${S.HM[S.per] ? '<p class="pky-rd pky-tg">Memuat hasil kerjamu</p>' : lagi(S.HG[S.per] || "Hasil kerjamu belum bisa dibaca sekarang.", "hadirLagi")}</div>`;
  const per = {}, berjalan = jalan(H), lewat = H.hariIni > H.bayar; H.hasil.forEach(x => { (per[x[0]] = per[x[0]] || []).push(x); }); const ada_ = Object.keys(per).length, jumlah = a => a.reduce((n, x) => n + x[3], 0), bulat = n => angka(Math.round(n * 100) / 100), semua = [...new Set(Object.keys(per).map(Number).concat(H.belum))].sort((a, b) => b - a), tampil = S.semua ? semua : semua.slice(0, 7), akhir = ada_ ? geser(H.dari, Math.max(...Object.keys(per))) : "", sampai = akhir > H.lapor ? akhir : H.lapor;
  const satu = i => { const t = geser(H.dari, i), a = per[i], baru = hariLalu(t, H) < SUSUL; return `<div class="pky-hs"><h3><b>${hariTgl(t)}</b><span${a || baru || lewat ? "" : ' class="pky-krg"'}>${a ? bulat(jumlah(a)) + " pcs" : lewat ? "tidak ada laporan" : baru ? "laporannya belum masuk" : "belum ada laporan"}</span></h3>${(a || []).map(x => `<div><p>${e(x[2] || "Tanpa proses")}<small>${pkyWarna(x[1], x[4])}</small></p><b>${bulat(x[3])}</b></div>`).join("")}</div>`; };
  const isi = berjalan ? '<a class="pky-tb pky-pn" href="/p/laporan-harian.html#isi" data-pky="isi">Isi laporan harian</a>' : "", besok = H.sampai === geser(H.hariIni, -1) ? `<p class="pky-rd pky-bw">Kerja mulai hari ini masuk periode berikutnya. Tekan panah kanan di atas untuk melihatnya.</p>` : "", potong = H.hasilDari ? `Hasil sebelum ${tgl(H.hasilDari)} tidak terbaca. ` : "";
  if (!semua.length) return `<div class="pky-kt">${pkyPilih(H)}<p class="pky-rd">Belum ada laporan atas namamu di periode ini.${lewat ? "" : " Kalau pekerjaanmu memang tidak dilaporkan per pcs, ini tidak apa-apa."}</p></div>${potong ? `<p class="pky-rd pky-bw">${potong}</p>` : ""}${besok}${isi}`;
  return `<div class="pky-kt">${pkyPilih(H)}<div class="pky-ak"><div><b>${bulat(jumlah(H.hasil))}</b><span>pcs, dari semua proses</span></div><div><b>${ada_}</b><span>hari ada laporannya</span></div></div></div>` +
    `<div class="pky-kt pky-hl">${tampil.map(satu).join("")}${semua.length > tampil.length ? `<button type="button" class="pky-tb pky-pn" data-pky="semua">Tampilkan ${semua.length - tampil.length} hari lagi</button>` : ""}</div>` +
    `<p class="pky-rd pky-bw">${potong}${berjalan && sampai ? `Terbaca sampai ${tgl(sampai)}. ` : ""}${lewat ? "Gajian periode ini sudah lewat. Ada yang kurang atau salah? Tanyakan ke admin." : "Cocokkan dengan catatanmu. Ada yang kurang atau salah? Beri tahu kepala line atau admin sebelum gajinya dihitung."}</p>` + besok + isi;
}

// ---------------------------------------------------------------- dokumen
function pkyLDok(id) {
  const d = S.I[id], kembali = '<button type="button" class="pky-tb pky-kb" data-pky="kembali">Kembali</button>'; if (S.IG[id]) return kembali + `<div class="pky-kt">${lagi(S.IG[id], "dokLagi")}</div>`; if (!d || d === "muat") return kembali + '<div class="pky-kt"><p class="pky-rd pky-tg">Membuka</p></div>';
  return kembali + `<div class="pky-kt pky-dok"><h1>${e(d.j)}</h1>${d.r ? `<p class="pky-rg">${e(d.r)}</p>` : ""}<p class="pky-rd">${d.m > S.D.hariIni ? "Mulai berlaku" : "Berlaku sejak"} ${tglT(d.m)}</p><div class="lh-app"><div class="dk-isi">${window.dkGambar_(d.i)}</div></div></div>`;
}

// ---------------------------------------------------------------- menggambar
function pkyLIsi() {
  if (S.galat) return `<div class="pky-kt">${lagi(S.galat, "muatLagi")}</div>`; if (!S.D) return '<div class="pky-kt"><p class="pky-rd pky-tg">Membuka datamu</p></div>'; const s = S.D.saya, t = tab(), id = dokId();
  return `<div class="pky-sp"><h1>${e(s.n)}</h1><span>${e(s.l)}</span></div>${S.kabar ? `<p class="pky-kbr" role="status">${e(S.kabar)}</p>` : ""}${S.usang ? `<div class="pky-us">${lagi("Belum bisa diperbarui. Yang tampil ini keadaan terakhir.", "segarLagi")}</div>` : ""}` + (id ? pkyLDok(id) : `<div class="pky-tab" role="tablist" aria-label="Bagian portal">${[["saya", "Saya", ""], ["hasil", "Hasil", "hasil"], ["hadir", "Kehadiran", "kehadiran"]].map(x => `<button type="button" role="tab" aria-selected="${t === x[0]}" data-pky="tab" data-v="${x[2]}">${x[1]}</button>`).join("")}</div>${t === "hadir" ? pkyLHadir() : t === "hasil" ? pkyLHasil() : pkyLSaya()}`);
}
function pkyGambar() {
  const w = $("#pky-app"); if (!w) return; const ketik = [...w.querySelectorAll("input")].map(i => [i.id, i.value]), fokus = document.activeElement && w.contains(document.activeElement) ? document.activeElement : null, arah = fokus && fokus.dataset.arah, kF = fokus && (fokus.id ? "#" + fokus.id : arah ? `[data-arah="${arah}"]:not(:disabled)` : fokus.dataset.pky ? `[data-pky="${fokus.dataset.pky}"]${fokus.dataset.v === undefined ? "" : `[data-v="${CSS.escape(fokus.dataset.v)}"]`}` : "");
  w.innerHTML = S.md === "masuk" ? pkyLMasuk() : S.md === "pin" ? pkyLPin() : pkyLIsi(); const sama = w.dataset.md === S.md; w.dataset.md = S.md; $("#pky-menu").hidden = S.md !== "isi" || !(S.D || S.galat);
  if (sama) { ketik.forEach(k => { const i = k[0] && document.getElementById(k[0]); if (i) i.value = k[1]; }); if (kF) { const f = w.querySelector(kF) || (arah && w.querySelector("[data-arah]:not(:disabled)")); if (f) f.focus({ preventScroll: true }); } } else if (S.md === "pin") $(S.G ? "#pky-baru" : "#pky-lama").focus();   // layar lain tidak mewarisi PIN yang tadi diketik
}
const AKSI = {
  lihat: () => { S.lihat = !S.lihat; pkyGambar(); }, batal: () => { S.md = "isi"; S.pesan = ""; S.lihat = false; pkyGambar(); }, muatLagi: pkyMuat, hadirLagi: () => pkyHadir(tab() === "saya" ? "" : S.per), periksaLagi: () => { const p = S.D.periksa; if (pkyButa("")) pkyHadir(""); if (p && (!S.H[p] || pkyButa(p))) pkyHadir(p); }, segarLagi: () => { S.muat = 0; pkySegar(false); }, dokLagi: pkyBukaDok,
  tab: v => { if (v === tujuan()) return; if (!v || tab() === "saya") S.per = ""; S.semua = false; if (v) pkyKe(v, tab() !== "saya"); else AKSI.kembali(); }, dok: v => pkyKe(v), kembali: () => { if (history.state && history.state.pky) history.back(); else pkyKe("", true); }, semua: () => { S.semua = true; pkyGambar(); },
  periode: v => { S.per = v; S.semua = false; if (S.H[v]) pkyGambar(); else pkyHadir(v); }, pin: () => { S.md = "pin"; S.G = null; S.pesan = S.kabar = ""; pkyGambar(); scrollTo(0, 0); }, isi: () => { pkyLepasLaporan(false); S.muat = 0; }, keluar: () => { pkyLepasLaporan(true); S.nomor = ""; pkyKeluar("Kamu sudah keluar dari HP ini."); }
};
function pkyPasang() {
  if ($("#pky-app")) return; const d = document.createElement("div"); d.id = "pky"; d.innerHTML = `<header class="pky-kp"><span class="pky-mr">RJD<b>APPAREL</b><i></i></span><details id="pky-menu" hidden><summary aria-label="Menu"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 4h12M2 8h12M2 12h12"/></svg></summary><div><button type="button" data-pky="pin">Ganti PIN</button><button type="button" data-pky="keluar">Keluar</button></div></details></header><div id="pky-app"></div>`;
  document.body.insertBefore(d, document.body.firstChild); document.title = "Portal karyawan RJD Apparel";
  d.addEventListener("click", x => { const t = x.target.closest("[data-pky]"); if (t && !t.disabled) { $("#pky-menu").open = false; AKSI[t.dataset.pky](t.dataset.v); } });
  d.addEventListener("submit", x => { x.preventDefault(); if (x.target.id === "pky-masuk") pkyMasuk(); else pkyGantiPin(); });
  document.addEventListener("click", x => { const m = $("#pky-menu"); if (m.open && !m.contains(x.target)) m.open = false; }); document.addEventListener("keydown", x => { if (x.key === "Escape") $("#pky-menu").open = false; });
  addEventListener("popstate", () => { S.kabar = ""; pkyGambar(); pkyBukaDok(); }); addEventListener("pageshow", x => { if (x.persisted) pkySegar(true); }); document.addEventListener("visibilitychange", () => { if (!document.hidden) pkySegar(false); }); addEventListener("storage", x => { if (x.key === "pky_sesi") { ingat = ""; pkyMulai(); } });   // keluar atau masuk di tab lain berlaku juga di sini
  pkyMulai();
}
if (typeof rjdSaatDomSiap_ === "function") rjdSaatDomSiap_(pkyPasang); else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", pkyPasang); else pkyPasang();
})();
