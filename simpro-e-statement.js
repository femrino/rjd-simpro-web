/* ============================================================================
 * TAB E-STATEMENT HALAMAN KAS (Femri 23 Des 2026: "kalau mau mencocokkan dengan buku kas tidak perlu buka tutup file e-statement"; dipilih bentuk
 * berdampingan, owner dan finance saja, lalu "tambahkan 1 2 3 dan 4 sekaligus"). Butuh gs >= yang memuat e-statement.js.
 *
 *   1. PEMBACA PDF BCA (ksPdf*, ksEsBacaPdf_): isi PDF dibaca di browser, PDF-nya sendiri tidak dikirim ke mana pun. Yang dikirim ke server hanya
 *      hasil bacaannya, dan server menghitung ulang semuanya sebelum menyimpan.
 *   2. TAB E-STATEMENT (#ks-es): unggah, Perlu dilihat, Sudah cocok, pilih pasangan, Catat ke buku kas.
 *   3. TANDA DI TAB LAIN: centang / "Belum ada di bank" di Buku kas, saldo rekening di Tutup bulan. Datanya jawaban getEStatement yang sama.
 *
 * E-statement hanya PEMBANDING: tidak ada satu tombol pun di sini yang mengubah SD Kas, kecuali lewat form Catat transaksi yang biasa.
 * Berkas ini dimuat SEBELUM simpro-kas.js (VERSI.json) dan tidak membaca apa pun miliknya saat dimuat; simpro-kas.js memanggilnya lewat typeof, jadi
 * halaman tetap utuh tanpa berkas ini. Harness jalan265, sabotase sabot-estatement-web.py.
 * ========================================================================== */

/* ---- 1. PEMBACA PDF ----------------------------------------------------------------------------------------------------------------------------
 * Ditulis sendiri, bukan pdf.js (1,5 MB): e-statement BCA dibuat satu mesin (iText) dengan bentuk yang selalu sama: teks biasa berkode WinAnsi, isi
 * dipadatkan (Flate), dan dikunci AES-256 TANPA sandi pembuka. Ketiganya bisa dibuka alat bawaan browser (DecompressionStream, crypto.subtle).
 * Yang tidak dikenal DITOLAK dengan kalimat yang bisa dibaca orang, tidak ditebak. Penjaga terakhirnya bukan pembaca ini melainkan angka cetakan
 * BCA sendiri: jumlah transaksi, total, saldo berjalan, dan saldo akhir dihitung ulang (ksEsPeriksaBaca_, lalu sekali lagi di server). */
const KS_PDF_MAKS_BYTE = 8 * 1024 * 1024;
function ksPdfGalat_(teks) { const g = new Error(teks); g.pdf = true; return g; }
/** Byte -> teks satu byte satu huruf (bukan TextDecoder("latin1"), yang diam-diam memakai windows-1252). */
function ksPdfTeks_(b) { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return s; }
function ksPdfByte_(s) { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }

/** Pengurai objek PDF. Nama = {n: "Type"}, rujukan = {r: 12}, kamus = {k: {...}}, larik = [...], teks = {s: "..."}, perintah isi halaman = {op: "Tj"}. */
function ksPdfPengurai_(s, awal) {
  let p = awal || 0;
  const putih = /[\x00\t\n\f\r ]/, batas = /[\x00\t\n\f\r ()<>\[\]{}\/%]/;
  const lewati = function () {
    for (;;) {
      while (p < s.length && putih.test(s[p])) p++;
      if (s[p] !== "%") return; while (p < s.length && s[p] !== "\n" && s[p] !== "\r") p++;
    }
  };
  const teks = function () {   // ( ... ) dengan kurung bersarang dan garis miring terbalik
    let t = "", dalam = 1; p++;
    for (; p < s.length; p++) {
      let c = s[p];
      if (c === "\\") {
        c = s[++p]; const o = /^[0-7]{1,3}/.exec(s.substr(p, 3));
        if (o) { t += String.fromCharCode(parseInt(o[0], 8) & 255); p += o[0].length - 1; }
        else if (c === "\r") { if (s[p + 1] === "\n") p++; } else if (c !== "\n") t += ({ n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" })[c] || c;
      } else if (c === "(") { dalam++; t += c; } else if (c === ")") { if (!--dalam) { p++; return { s: t }; } t += c; } else t += c;
    }
    throw ksPdfGalat_("Isi PDF ini terpotong.");
  };
  const baca = function () {
    lewati(); if (p >= s.length) return undefined;
    const c = s[p];
    if (c === "(") return teks();
    if (c === "/") { const m = p + 1; p++; while (p < s.length && !batas.test(s[p])) p++; return { n: s.slice(m, p).replace(/#([0-9A-Fa-f]{2})/g, function (_, h) { return String.fromCharCode(parseInt(h, 16)); }) }; }
    if (c === "[") { p++; const a = []; for (;;) { lewati(); if (p >= s.length) throw ksPdfGalat_("Isi PDF ini terpotong."); if (s[p] === "]") { p++; return a; } a.push(baca()); } }
    if (c === "<" && s[p + 1] === "<") {
      p += 2; const k = {};
      for (;;) { lewati(); if (p >= s.length) throw ksPdfGalat_("Isi PDF ini terpotong."); if (s[p] === ">") { p += 2; return { k: k }; } const nm = baca(); if (!nm || nm.n === undefined) throw ksPdfGalat_("Isi PDF ini rusak."); k[nm.n] = baca(); }
    }
    if (c === "<") { const m = s.indexOf(">", p); let h = s.slice(p + 1, m < 0 ? s.length : m).replace(/\s/g, ""); p = m < 0 ? s.length : m + 1; if (h.length % 2) h += "0"; let t = ""; for (let i = 0; i < h.length; i += 2) t += String.fromCharCode(parseInt(h.substr(i, 2), 16)); return { s: t }; }
    const m = p; while (p < s.length && !batas.test(s[p])) p++;
    if (p === m) { p++; return { op: c }; }
    const w = s.slice(m, p);
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(w)) {
      const r = /^\d+$/.test(w) ? /^\s+\d+\s+R(?![A-Za-z0-9])/.exec(s.substr(p, 24)) : null; if (r) { p += r[0].length; return { r: Number(w) }; }
      return Number(w);
    }
    return w === "true" ? true : w === "false" ? false : w === "null" ? null : { op: w };
  };
  return { baca: baca, letak: function () { return p; } };
}
/** Membuka yang dipadatkan. */
function ksPdfMekar_(b) {
  const alir = new DecompressionStream("deflate"), tulis = alir.writable.getWriter();
  tulis.write(b).catch(function () {}); tulis.close().catch(function () {});   // galatnya muncul di pembacanya, satu kali
  return new Response(alir.readable).arrayBuffer().then(function (a) { return new Uint8Array(a); });
}
/** Kunci isi berkas (Standard V5 R5, sandi pembuka kosong). null = berkasnya tidak dikunci. */
function ksPdfKunci_(kunci) {
  if (!kunci) return Promise.resolve(null);
  const k = kunci.k, U = k.U && k.U.s, UE = k.UE && k.UE.s, cf = k.CF && k.CF.k[(k.StmF || {}).n];
  if (!k.Filter || k.Filter.n !== "Standard" || k.V !== 5 || k.R !== 5 || !U || !UE || !cf || (cf.k.CFM || {}).n !== "AESV3") return Promise.reject(ksPdfGalat_("PDF ini dikunci dengan cara yang belum dikenal SIMPRO. Pakai e-statement asli dari BCA."));
  const S = crypto.subtle, nol = new Uint8Array(16);
  return S.digest("SHA-256", ksPdfByte_(U.slice(32, 40))).then(function (h) {
    if (ksPdfTeks_(new Uint8Array(h)) !== U.slice(0, 32)) throw ksPdfGalat_("PDF ini memakai sandi. Buka dulu PDF-nya, simpan ulang tanpa sandi, lalu unggah lagi.");
    return S.digest("SHA-256", ksPdfByte_(U.slice(40, 48)));
  }).then(function (h) { return S.importKey("raw", h, "AES-CBC", false, ["encrypt", "decrypt"]); }).then(function (kc) {
    // UE tidak berganjal, sedangkan crypto.subtle menuntut ganjal: satu blok ganjal dibuat sendiri dan disambung di belakangnya.
    const ue = ksPdfByte_(UE.slice(0, 32));
    return S.encrypt({ name: "AES-CBC", iv: ue.slice(16) }, kc, new Uint8Array(0)).then(function (g) {
      const utuh = new Uint8Array(48); utuh.set(ue); utuh.set(new Uint8Array(g), 32); return S.decrypt({ name: "AES-CBC", iv: nol }, kc, utuh);
    });
  }).then(function (kunciIsi) { return S.importKey("raw", kunciIsi, "AES-CBC", false, ["decrypt"]); });
}
/** Membuka berkasnya: { ambil(objek) -> objek yang dirujuk, isi(nomor) -> Promise byte aliran, akar }. */
function ksPdfBuka_(byte) {
  const s = ksPdfTeks_(byte); if (s.slice(0, 1024).indexOf("%PDF-") < 0) return Promise.reject(ksPdfGalat_("Berkas ini bukan PDF."));
  const obj = {}, alir = {}, cari = /(\d+)[ \t\r\n]+(\d+)[ \t\r\n]+obj\b|\btrailer\b/g; let m, akar = null, kunci = null;
  // Objeknya disisir berurutan, tidak lewat daftar letaknya (xref): berlaku untuk kedua bentuk daftar itu, dan isi aliran dilompati sepanjang Length.
  while ((m = cari.exec(s))) {
    const u = ksPdfPengurai_(s, cari.lastIndex), v = u.baca(); let p = u.letak(); const kamus = v && v.k;
    if (m[1] !== undefined) obj[m[1]] = v;
    if (kamus && (m[1] === undefined || (kamus.Type || {}).n === "XRef")) { if (kamus.Root) akar = kamus.Root; if (kamus.Encrypt) kunci = kamus.Encrypt; }
    const st = /^\s*stream(\r\n|\n|\r)/.exec(s.substr(p, 32));
    if (m[1] !== undefined && kamus && st) {
      p += st[0].length; const n = typeof kamus.Length === "number" ? kamus.Length : s.indexOf("endstream", p) - p; if (!(n >= 0) || p + n > s.length) return Promise.reject(ksPdfGalat_("PDF ini terpotong. Unduh ulang dari BCA."));
      alir[m[1]] = byte.subarray(p, p + n); p += n;
    }
    cari.lastIndex = Math.max(p, cari.lastIndex);
  }
  if (!akar) return Promise.reject(ksPdfGalat_("PDF ini rusak atau belum selesai diunduh."));
  const ambil = function (o) { let n = 0; while (o && o.r !== undefined && n++ < 20) o = obj[o.r]; return o; };
  return ksPdfKunci_(ambil(kunci)).then(function (kc) {
    const isi = function (no) {
      const d = obj[no] && obj[no].k, b = alir[no]; if (!d || !b) return Promise.reject(ksPdfGalat_("Isi PDF ini tidak lengkap."));
      const f = [].concat(ambil(d.Filter) || []).map(function (x) { return ambil(x).n; });
      if (f.some(function (x) { return x !== "FlateDecode"; }) || f.length > 1 || (d.DecodeParms && d.DecodeParms.k && d.DecodeParms.k.Predictor > 1)) return Promise.reject(ksPdfGalat_("Isi PDF ini dipadatkan dengan cara yang belum dikenal SIMPRO."));
      const polos = kc ? crypto.subtle.decrypt({ name: "AES-CBC", iv: b.slice(0, 16) }, kc, b.slice(16)).then(function (a) { return new Uint8Array(a); }) : Promise.resolve(b);
      return polos.then(function (x) { return f.length ? ksPdfMekar_(x) : x; });
    };
    // objek yang disimpan di dalam aliran (ObjStm)
    const wadah = Object.keys(obj).filter(function (n) { return obj[n] && obj[n].k && (obj[n].k.Type || {}).n === "ObjStm"; });
    return Promise.all(wadah.map(isi)).then(function (a) {
      a.forEach(function (b, i) {
        const t = ksPdfTeks_(b), d = obj[wadah[i]].k, kepala = t.slice(0, d.First).trim().split(/\s+/).map(Number);
        for (let j = 0; j < d.N; j++) { const no = kepala[j * 2]; if (!(no in obj)) obj[no] = ksPdfPengurai_(t, d.First + kepala[j * 2 + 1]).baca(); }
      });
      return { ambil: ambil, isi: isi, akar: akar };
    });
  }).catch(function (e) { throw e && e.pdf ? e : ksPdfGalat_("PDF ini tidak bisa dibuka. Unduh ulang dari BCA, lalu coba lagi."); });
}
/** Kata-kata satu halaman beserta letaknya: [{ x, x2, y, t }], y dari atas. Letak dihitung per huruf dari lebar huruf fontnya, seperti layar PDF. */
function ksPdfKata_(teks, huruf, tinggi) {
  const kata = [], u = ksPdfPengurai_(teks, 0), kali = function (a, b) { return [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]]; };
  let C = [1, 0, 0, 1, 0, 0], T = C, L = C, f = null, uk = 0, tc = 0, tw = 0, tl = 0, th = 1, tumpuk = [], a = [], o;
  const tulis = function (s) {
    if (!f) throw ksPdfGalat_("Huruf di PDF ini belum dikenal SIMPRO."); let k = null;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i), g = kali(T, C), maju = ((f.lebar[c - f.awal] || 0) / 1000 * uk + tc + (c === 32 ? tw : 0)) * th;
      if (c === 32 || c === 160) k = null; else { if (!k) { k = { x: g[4], x2: 0, y: tinggi - g[5], t: "" }; kata.push(k); } k.t += c > 127 ? new TextDecoder("windows-1252").decode(new Uint8Array([c])) : s[i]; }
      T = kali([1, 0, 0, 1, maju, 0], T); if (k) k.x2 = kali(T, C)[4] - tc * th;
    }
  };
  const turun = function (x, y) { L = kali([1, 0, 0, 1, x, y], L); T = L; };
  while ((o = u.baca()) !== undefined) {
    if (!o || o.op === undefined) { a.push(o); continue; }
    switch (o.op) {
      case "q": tumpuk.push([C, f, uk, tc, tw, tl, th]); break;
      case "Q": if (tumpuk.length) { const t = tumpuk.pop(); C = t[0]; f = t[1]; uk = t[2]; tc = t[3]; tw = t[4]; tl = t[5]; th = t[6]; } break;
      case "cm": C = kali(a.slice(-6), C); break;
      case "BT": T = L = [1, 0, 0, 1, 0, 0]; break;
      case "Tf": f = huruf[(a[0] || {}).n] || null; uk = a[1]; break;
      case "Tc": tc = a[0]; break; case "Tw": tw = a[0]; break; case "TL": tl = a[0]; break; case "Tz": th = a[0] / 100; break;
      case "Td": turun(a[0], a[1]); break; case "TD": tl = -a[1]; turun(a[0], a[1]); break; case "T*": turun(0, -tl); break;
      case "Tm": T = L = a.slice(-6); break;
      case "Tj": tulis(a[0].s); break; case "'": turun(0, -tl); tulis(a[0].s); break; case "\"": tw = a[0]; tc = a[1]; turun(0, -tl); tulis(a[2].s); break;
      case "TJ": a[0].forEach(function (x) { if (typeof x === "number") T = kali([1, 0, 0, 1, -x / 1000 * uk * th, 0], T); else tulis(x.s); }); break;
      case "BI": throw ksPdfGalat_("PDF ini berisi gambar yang belum dikenal SIMPRO.");
    }
    a = [];
  }
  return kata;
}
/** Semua halaman -> larik halaman berisi baris; baris = kata-kata pada ketinggian yang sama, dari kiri ke kanan. */
function ksPdfHalaman_(byte) {
  return ksPdfBuka_(byte).then(function (P) {
    const daftar = [], telusur = function (o, warisan, dalam) {
      const n = P.ambil(o), k = n && n.k; if (!k || dalam > 30) throw ksPdfGalat_("Halaman PDF ini tidak terbaca.");
      const w = { Resources: k.Resources || warisan.Resources, MediaBox: k.MediaBox || warisan.MediaBox };
      if (k.Kids) { P.ambil(k.Kids).forEach(function (x) { telusur(x, w, dalam + 1); }); return; }
      daftar.push({ isi: [].concat(k.Contents && k.Contents.r !== undefined && Array.isArray(P.ambil(k.Contents)) ? P.ambil(k.Contents) : k.Contents || []), res: P.ambil(w.Resources), kotak: P.ambil(w.MediaBox) });
    };
    telusur(P.ambil(P.akar).k.Pages, {}, 0);
    return Promise.all(daftar.map(function (h) {
      const F = P.ambil(((h.res || {}).k || {}).Font), huruf = {};
      Object.keys((F || {}).k || {}).forEach(function (nm) {
        const d = P.ambil(F.k[nm]).k, enc = P.ambil(d.Encoding), lebar = P.ambil(d.Widths);
        if (d.Subtype.n !== "Type0" && lebar && enc && enc.n === "WinAnsiEncoding") huruf[nm] = { lebar: lebar.map(function (x) { return P.ambil(x); }), awal: P.ambil(d.FirstChar) || 0 };
      });
      return Promise.all(h.isi.map(function (x) { return P.isi(x.r); })).then(function (a) {
        const kata = ksPdfKata_(a.map(ksPdfTeks_).join("\n"), huruf, h.kotak ? h.kotak[3] : 842).sort(function (x, y) { return x.y - y.y || x.x - y.x; }), baris = [];
        kata.forEach(function (k) { const b = baris[baris.length - 1]; if (b && Math.abs(b.y - k.y) < 1.5) b.kata.push(k); else baris.push({ y: k.y, kata: [k] }); });
        baris.forEach(function (b) {
          b.kata.sort(function (x, y) { return x.x - y.x; });
          b.kata = b.kata.reduce(function (r, k) { const l = r[r.length - 1]; if (l && k.x - l.x2 < 0.6) { l.t += k.t; l.x2 = k.x2; } else r.push(k); return r; }, []);   // satu kata yang ditulis berpotongan
        });
        return baris;
      });
    }));
  });
}

const KS_ES_BULAN = ["JANUARI", "FEBRUARI", "MARET", "APRIL", "MEI", "JUNI", "JULI", "AGUSTUS", "SEPTEMBER", "OKTOBER", "NOVEMBER", "DESEMBER"];
/** "12,345,678.90" -> 1234567890 (sen, bilangan bulat). NaN kalau bukan angka cetakan BCA. */
function ksEsSen_(t) { return /^\d{1,3}(,\d{3})*\.\d{2}$/.test(String(t || "")) ? Number(String(t).replace(/[,.]/g, "")) : NaN; }
/**
 * Membaca satu e-statement BCA. Kolomnya dikenali dari LETAKNYA, bukan dari urutan teksnya: tanggal < 80, jenis < 185, keterangan < 300, CBG < 340,
 * mutasi < 460, saldo (satuan titik PDF). -> { bank, noRek, bulan "yyyy-MM", awal, akhir, masuk, nMasuk, keluar, nKeluar, baris: [{ tgl, jenis, ket, cbg, sen,
 * saldo|null }] }, semua uang dalam SEN dan yang keluar negatif. Menolak (melempar) kalau hitungannya tidak sama dengan cetakan BCA.
 */
function ksEsBacaPdf_(byte) {
  if (typeof DecompressionStream !== "function" || typeof crypto === "undefined" || !crypto.subtle) return Promise.reject(ksPdfGalat_("Browser ini terlalu lama untuk membaca PDF. Perbarui browsernya, atau unggah dari laptop."));
  if (byte.length > KS_PDF_MAKS_BYTE) return Promise.reject(ksPdfGalat_("Berkasnya terlalu besar untuk sebuah e-statement."));
  return ksPdfHalaman_(byte).then(function (hal) {
    const E = { bank: "BCA", noRek: "", bulan: "", awal: NaN, akhir: NaN, masuk: NaN, nMasuk: NaN, keluar: NaN, nKeluar: NaN, baris: [] }, aneh = []; let bca = false;
    hal.forEach(function (baris) {
      let dalam = false;
      baris.forEach(function (b) {
        const t = b.kata.map(function (k) { return k.t; }).join(" "), di = function (a, z) { return b.kata.filter(function (k) { return k.x >= a && k.x < z; }).map(function (k) { return k.t; }); };
        if (!dalam) {
          const r = /NO\. ?REKENING ?: ?(\d{6,20})/.exec(t), pr = /PERIODE ?: ?([A-Z]+) (\d{4})/.exec(t);
          if (/REKENING/.test(t)) bca = true;
          if (r) { if (E.noRek && E.noRek !== r[1]) throw ksPdfGalat_("PDF ini berisi lebih dari satu rekening."); E.noRek = r[1]; }
          if (pr) { const i = KS_ES_BULAN.indexOf(pr[1]), bl = i < 0 ? "" : pr[2] + "-" + ("0" + (i + 1)).slice(-2); if (E.bulan && E.bulan !== bl) throw ksPdfGalat_("PDF ini berisi lebih dari satu bulan."); E.bulan = bl; }
          if (/MATA ?UANG ?: ?[A-Z]{3}/.test(t) && !/MATA ?UANG ?: ?IDR/.test(t)) throw ksPdfGalat_("E-statement ini bukan rekening rupiah.");
          if (b.kata.some(function (k) { return k.t === "KETERANGAN"; }) && b.kata.some(function (k) { return k.t === "SALDO"; })) dalam = true;
          return;
        }
        if (/^Bersambung/i.test(t)) return;
        const kaki = /^(SALDO AWAL|MUTASI CR|MUTASI DB|SALDO AKHIR) ?: ?([\d,.]+)(?: (\d+))?$/.exec(t);
        if (kaki) {
          const n = ksEsSen_(kaki[2]);
          if (kaki[1] === "SALDO AWAL") { if (E.awal !== n) aneh.push(t); } else if (kaki[1] === "SALDO AKHIR") E.akhir = n;
          else if (kaki[1] === "MUTASI CR") { E.masuk = n; E.nMasuk = Number(kaki[3]); } else { E.keluar = n; E.nKeluar = Number(kaki[3]); }
          return;
        }
        const tgl = di(-99, 80), jenis = di(80, 185).join(" "), ket = di(185, 300).join(" "), cbg = di(300, 340).join(" "), mut = di(340, 460), sal = di(460, 9999), x = E.baris[E.baris.length - 1];
        if (tgl.length && /^\d\d\/\d\d$/.test(tgl[0])) {
          if (/^SALDO AWAL/.test(jenis)) { E.awal = ksEsSen_(sal[0]); return; }
          const n = ksEsSen_(mut[0]); if (isNaN(n) || !n || mut.length > 2 || (mut[1] && mut[1] !== "DB") || (sal[0] && isNaN(ksEsSen_(sal[0])))) { aneh.push(t); return; }
          E.baris.push({ tgl: tgl[0], jenis: jenis, ket: ket ? [ket] : [], cbg: cbg, sen: mut[1] ? -n : n, saldo: sal[0] ? ksEsSen_(sal[0]) : null });
        } else if (x && !tgl.length && !mut.length && !sal.length) { if (jenis) x.jenis += " " + jenis; if (ket) x.ket.push(ket); } else aneh.push(t);
      });
    });
    if (!bca || !E.noRek || !E.bulan || isNaN(E.awal)) throw ksPdfGalat_("Berkas ini bukan e-statement BCA, atau bentuknya sudah berubah.");
    E.baris.forEach(function (b) { b.tgl = E.bulan.slice(0, 4) + "-" + b.tgl.slice(3) + "-" + b.tgl.slice(0, 2); });
    const sebab = ksEsPeriksaBaca_(E, aneh); if (sebab) { const g = ksPdfGalat_(sebab); g.hasil = E; throw g; }
    return E;
  }).catch(function (e) { throw e && e.pdf ? e : ksPdfGalat_("PDF ini tidak bisa dibaca sebagai e-statement BCA."); });
}
/** "" = hasil bacaannya sama dengan cetakan BCA. Penjaga yang sama ada di server (esPeriksaIsi_, e-statement.js): yang di sini supaya sebabnya langsung terbaca. */
function ksEsPeriksaBaca_(E, aneh) {
  const cr = E.baris.filter(function (b) { return b.sen > 0; }), db = E.baris.filter(function (b) { return b.sen < 0; }), jml = function (a) { return a.reduce(function (s, b) { return s + Math.abs(b.sen); }, 0); };
  if (jml(cr) !== E.masuk || cr.length !== E.nMasuk) return "Total masuk yang terbaca berbeda dengan cetakan BCA.";
  if (jml(db) !== E.keluar || db.length !== E.nKeluar) return "Total keluar yang terbaca berbeda dengan cetakan BCA.";
  let s = E.awal, putus = ""; E.baris.forEach(function (b) { s += b.sen; if (b.saldo !== null && b.saldo !== s && !putus) putus = b.tgl; });
  if (putus) return "Saldo berjalan yang terbaca tidak menyambung mulai tanggal " + Number(putus.slice(8)) + ".";
  if (s !== E.akhir) return "Saldo akhir yang terbaca berbeda dengan cetakan BCA.";
  if (E.baris.some(function (b) { return b.tgl.slice(0, 7) !== E.bulan; })) return "Ada transaksi bertanggal di luar bulan e-statement ini.";
  return aneh && aneh.length ? "Ada baris yang tidak dikenali: " + String(aneh[0]).slice(0, 60) : "";
}

/* ---- 2. TAB E-STATEMENT ------------------------------------------------------------------------------------------------------------------------
 * Satu jawaban getEStatement per bulan (KS_ES) dipakai tiga tempat: tab ini, tanda di Buku kas, dan saldo di Tutup bulan, jadi angkanya tidak bisa
 * saling membantah. Layar TIDAK mencocokkan apa pun: kelompok, saran, dan tandanya hitungan server (esCocokkan_).
 * Dimuat dengan panggilan SENDIRI sesudah buku kas tampil (ksEsSegar_), jadi halaman tidak menunggunya. Gagal = Buku kas dan Tutup bulan tampil seperti
 * sebelum fitur ini ada, dan sebabnya tertulis di tab ini. Sesudah ada tulisan di buku kas, isinya BASI sampai dibaca ulang: tab ini redup dan tidak bisa
 * ditekan, tanda di Buku kas dilepas. */
let KS_ES = {};                 // "yyyy-MM" -> { d: jawaban getEStatement, t: waktu tibanya, basi }
let KS_ES_JALAN = "", KS_ES_URUT = 0, KS_ES_GALAT = null;   // bulan yang sedang diminta; jawaban yang disusul dibuang; {bulan, teks} gagal terakhir
let KS_ES_REK = "", KS_ES_SARING = "lihat", KS_ES_CARI = "", KS_ES_BUKA = {}, KS_ES_BARU = {}, KS_ES_SIBUK = false, KS_ES_PESAN = null;
let KS_ES_ASAL = null, KS_ES_BERKAS = null;   // form Catat yang dibuka dari sini; unggahan yang sedang disiapkan

function ksEsRp_(n, plus) { return (n < 0 ? "\u2212" : plus && n > 0 ? "+" : "") + "Rp " + ksRp(Math.abs(n)); }
function ksEsJml_(a) { return Math.round(a.reduce(function (s, x) { return s + x.n * 100; }, 0)); }   // sen
function ksEsKunci_(g) { return (g.b[0] || g.k[0]).id; }
function ksEsTglGrup_(g) { return (g.b[0] || g.k[0]).t; }
function ksEsBoleh_() { return !!(KS_DATA && KS_DATA.bisaFinance); }
function ksEsJaringan_(e) { return e instanceof TypeError || /Failed to fetch|NetworkError|Load failed/i.test(String((e && e.message) || e)); }

function ksEsMuat_(bulan) {
  if (!KS_ID_TOKEN || !bulan) return;
  const urut = ++KS_ES_URUT; KS_ES_JALAN = bulan; KS_ES_GALAT = null;
  ksKirim_("getEStatement", { bulan: bulan }).then(function (d) {
    if (!Array.isArray(d.rek)) throw new Error("Server belum mengenal e-statement.");
    if (urut !== KS_ES_URUT) return;
    KS_ES_JALAN = ""; KS_ES[bulan] = { d: d, t: Date.now() }; ksEsGambar_(); ksMasukTiba_("ks-es");
  }).catch(function (e) {
    if (urut !== KS_ES_URUT) return;
    KS_ES_JALAN = ""; KS_ES_GALAT = { bulan: bulan, teks: "E-statement gagal dimuat: " + (ksEsJaringan_(e) ? "sambungan ke server terputus di tengah jalan." : String((e && e.message) || e)) };
    ksEsGambar_();
  });
}
function ksEsMemuat_() { return !!KS_ES_JALAN; }
/** Dipanggil ksMuat sesudah buku kas segar: tandanya dihitung dari buku yang sama segarnya. Yang baru saja tiba (tabnya terbuka sejak halaman dimuat)
 *  tidak diminta dua kali. */
function ksEsSegar_() {
  const c = KS_ES[KS_BULAN]; if (!ksEsBoleh_() || KS_ES_JALAN === KS_BULAN || (c && !c.basi && Date.now() - c.t < 5000)) return;
  ksEsMuat_(KS_BULAN);
}
/** Ada yang baru ditulis: yang tersimpan di sini, juga jawaban yang masih di jalan, dihitung dari keadaan sebelumnya. */
function ksEsBasi_() { KS_ES_URUT++; KS_ES_JALAN = ""; Object.keys(KS_ES).forEach(function (b) { KS_ES[b].basi = true; }); }
function ksEsGambar_() { ksEsRender_(); ksEsTandaBuku_(); ksEsTutup_(); }

function ksEsWadah_() {
  let el = document.getElementById("ks-es"); if (el) return el;
  const isi = document.getElementById("ks-isi"); if (!isi) return null;
  el = document.createElement("div"); el.id = "ks-es"; el.className = "es"; isi.appendChild(el);
  el.addEventListener("click", ksEsKlik_);
  el.addEventListener("input", function (e) { if (e.target.id === "es-cari") { KS_ES_CARI = e.target.value.trim(); ksEsIsi_(); } });
  return el;
}
function ksEsRek_(d) { return d.rek.filter(function (r) { return r.akun === KS_ES_REK; })[0] || d.rek[0] || null; }
function ksEsRender_() {
  const el = ksEsWadah_(); if (!el) return;
  if (!ksEsBoleh_() || KS_TAB !== "es") { el.innerHTML = ""; return; }   // digambar hanya selagi tabnya dibuka
  const c = KS_ES[KS_BULAN], d = c && c.d, bulan = ksEsc_(ksNamaBulan(KS_BULAN)), galat = KS_ES_GALAT && KS_ES_GALAT.bulan === KS_BULAN ? KS_ES_GALAT.teks : "";
  if ((!d || c.basi) && KS_ES_JALAN !== KS_BULAN && !galat) ksEsMuat_(KS_BULAN);
  if (!d || (c.basi && galat)) {
    el.classList.remove("es-basi");
    el.innerHTML = '<div class="ks-kartu es-nihil" id="es-status">' + (galat ? '<b class="es-merah">' + ksEsc_(galat) + '</b><button class="ks-btn" type="button" data-es="muat">Coba lagi</button>' : 'Memuat e-statement ' + bulan + '...') + '</div>';
    return;
  }
  el.classList.toggle("es-basi", !!c.basi);
  const r = ksEsRek_(d), fokus = document.activeElement && document.activeElement.id === "es-cari" ? document.activeElement.selectionStart : -1;
  const kabar = KS_ES_PESAN || (galat ? { teks: galat + " Yang tampil mungkin bukan yang terbaru.", galat: true } : null); if (r) KS_ES_REK = r.akun;
  const atas = '<div class="es-atas"><div class="es-rek" role="group" aria-label="Rekening">' + d.rek.map(function (x) {
    const n = x.ada ? x.grup.filter(function (g) { return g.s === "lihat"; }).length : 0;
    return '<button type="button" data-es="rek" data-n="' + ksEsc_(x.akun) + '" aria-pressed="' + (x === r) + '">' + ksEsc_(x.nama) + (n ? '<i aria-label="' + n + ' perlu dilihat">' + n + '</i>' : '') + '</button>';
  }).join("") + '</div><button class="ks-btn' + (r && r.ada ? '' : ' hidden') + ' es-unggah" type="button" data-es="unggah">Unggah PDF</button></div>' +
    (d.peringatan || []).map(function (t) { return '<p class="es-pesan galat">' + ksEsc_(t) + '</p>'; }).join("") +
    '<p class="es-pesan' + (kabar ? (kabar.galat ? ' galat' : '') : ' hidden') + '" id="es-pesan" role="status">' + (kabar ? ksEsc_(kabar.teks) : '') + '</p>';
  if (!r || !r.ada) {
    const ada = (d.bulanAda || []).filter(function (b) { return b !== KS_BULAN; }), dekat = ada.filter(function (b) { return b < KS_BULAN; }).pop() || ada[0], jalan = KS_BULAN >= String(KS_DATA.hariIni || "").slice(0, 7);
    el.innerHTML = atas + '<div class="ks-kartu es-nihil"><b>' + (r ? 'E-statement ' + bulan + ' belum diunggah' : 'Belum ada e-statement') + '</b>' +
      (r && jalan ? 'BCA menerbitkannya sesudah bulannya selesai.' : 'Unggah PDF e-statement dari BCA. Beberapa berkas bisa dipilih sekaligus; rekening dan bulannya dibaca dari isinya.') +
      '<div class="es-nihil-aksi"><button class="ks-btn ks-btn-utama" type="button" data-es="unggah">Unggah PDF</button>' + (dekat ? '<button class="ks-btn" type="button" data-es="bulan" data-n="' + dekat + '">Lihat ' + ksEsc_(ksNamaBulan(dekat)) + '</button>' : '') + '</div></div>';
    return;
  }
  const beda = Math.round((r.saldoAkhir - r.saldoBuku) * 100) / 100;
  el.innerHTML = atas + '<div class="ks-kartu es-ring"><div><span>Saldo akhir di bank</span><b>' + ksEsRp_(r.saldoAkhir) + '</b></div><div><span>Saldo akhir di buku kas</span><b>' + ksEsRp_(r.saldoBuku) + '</b></div>' +
    '<div><span>Selisih</span><b class="' + (beda ? 'es-merah' : 'es-hijau') + '">' + ksEsRp_(beda) + '</b></div><div><span>Transaksi bank yang cocok</span><b>' + r.cocok + ' dari ' + r.jumlah + '</b></div></div>' +
    '<div class="es-alat"><input id="es-cari" type="search" placeholder="Cari nama, keterangan, atau jumlah" aria-label="Cari di e-statement" autocomplete="off" value="' + ksEsc_(KS_ES_CARI) + '"><div class="es-cip" id="es-cip" role="group" aria-label="Tampilkan"></div></div>' +
    '<div class="ks-kartu es-tabel"><div class="es-kepala"><div>E-statement<small>' + ksEsc_(r.nama) + ', ' + bulan + '</small></div><div></div><div>Buku kas<small>Catatan SIMPRO</small></div></div><div id="es-isi"></div></div>' +
    '<p class="es-kaki">Diunggah ' + ksEsc_(String(r.oleh || "").split("@")[0]) + (r.waktu ? ', ' + ksEsc_(ksTgl(r.waktu.slice(0, 10)) + " " + r.waktu.slice(0, 4)) : '') + '. <button class="es-lipat" type="button" data-es="hapus">Hapus e-statement ini</button></p>';
  ksEsIsi_();
  if (fokus >= 0) { const q = document.getElementById("es-cari"); q.focus({ preventScroll: true }); try { q.setSelectionRange(fokus, fokus); } catch (e) { /* bukan kotak teks */ } }
}
/** Isi tabelnya saja, supaya kotak Cari tidak kehilangan ketikan dan fokusnya. */
function ksEsIsi_() {
  const el = document.getElementById("es-isi"), c = KS_ES[KS_BULAN]; if (!el || !c) return;
  const r = ksEsRek_(c.d), q = KS_ES_CARI.toLowerCase(), angka = /\d/.test(q) ? q.replace(/[.\s]|rp/g, "").replace(",", ".") : "";
  const cocok = function (g) { return !q || g.b.concat(g.k).some(function (x) { return (x.j + " " + x.k).toLowerCase().indexOf(q) >= 0 || (angka && String(Math.abs(x.n)).indexOf(angka) >= 0); }); };
  const urut = function (p, q2) { const a = ksEsTglGrup_(p), b = ksEsTglGrup_(q2); return a < b ? -1 : a > b ? 1 : 0; }, semua = r.grup.slice().sort(urut);
  const lihat = semua.filter(function (g) { return g.s === "lihat"; }), beres = semua.filter(function (g) { return g.s !== "lihat"; });
  document.getElementById("es-cip").innerHTML = [["lihat", 'Perlu dilihat' + (lihat.length ? '<i>' + lihat.length + '</i>' : '')], ["ok", "Sudah cocok"], ["semua", "Semua"]].map(function (x) {
    return '<button type="button" data-es="saring" data-n="' + x[0] + '" aria-pressed="' + (KS_ES_SARING === x[0]) + '">' + x[1] + '</button>'; }).join("");
  const A = KS_ES_SARING === "ok" ? [] : lihat.filter(cocok), B = KS_ES_SARING === "lihat" ? [] : beres.filter(cocok); let h = "", hari = "";
  if (A.length) h += '<div class="es-tgl lihat">Perlu dilihat</div>' + A.map(ksEsBaris_).join("");
  B.forEach(function (g) { const t = ksEsTglGrup_(g); if (t !== hari) { hari = t; h += '<div class="es-tgl">' + ksEsc_(ksTgl(t)) + '</div>'; } h += ksEsBaris_(g); });
  if (!h) h = q ? '<div class="es-nihil"><b>Tidak ada yang cocok dengan pencarian</b>' + (KS_ES_SARING === "semua" ? '' : '<button class="ks-btn" type="button" data-es="saring" data-n="semua">Cari di semua transaksi</button>') + '</div>'
    : KS_ES_SARING === "ok" ? '<div class="es-nihil"><b>Belum ada yang cocok</b></div>'
    : '<div class="es-nihil"><b class="es-hijau">' + (r.jumlah ? 'Semua transaksi bank sudah ada di buku kas' : 'Tidak ada transaksi di rekening ini') + '</b>' + (r.jumlah ? 'Tidak ada yang perlu dilihat.' : '') + '</div>';
  if (KS_ES_SARING === "lihat" && !q && r.cocok) h += '<div class="es-lipatan"><span>' + r.cocok + ' transaksi bank' + (lihat.length ? ' lainnya' : '') + ' sudah cocok dengan buku kas</span><button class="ks-btn-kecil" type="button" data-es="saring" data-n="semua">Lihat</button></div>';
  el.innerHTML = h;
}
function ksEsTr_(x, tgl) {
  return '<div class="es-tr"><b>' + ksEsc_(x.j) + '</b><em' + (x.n > 0 ? ' class="plus"' : '') + '>' + ksEsRp_(x.n, true) + '</em><small>' + (tgl ? '<mark>' + ksEsc_(ksTgl(x.t)) + '</mark>' + (x.k ? ' &middot; ' : '') : '') + ksEsc_(x.k) + '</small></div>';
}
function ksEsSisi_(g, sisi) {
  const a = g[sisi], tgl = g.s === "lihat" || g.s === "man" || !!g.g;
  if (!a.length) return '<div class="es-kosong">' + (sisi === "k" ? 'Belum ada di buku kas.' : 'Belum ada di e-statement.') + '</div>';
  if (a.length <= 3) return a.map(function (x) { return ksEsTr_(x, tgl); }).join("");
  const kunci = ksEsKunci_(g) + sisi, buka = !!KS_ES_BUKA[kunci] || !!KS_ES_CARI, t = ksEsJml_(a) / 100;
  return ksEsTr_({ j: g.nm || "Beberapa transaksi", n: t, k: a.length + (sisi === "b" ? " transaksi bank" : " baris buku kas"), t: a[0].t }, tgl) +
    '<button class="es-lipat" type="button" data-es="lipat" data-n="' + ksEsc_(kunci) + '" aria-expanded="' + buka + '">' + (buka ? 'Tutup rinciannya' : 'Lihat rinciannya') + '</button>' + (buka ? '<div class="es-rinci">' + a.map(function (x) { return ksEsTr_(x, tgl); }).join("") + '</div>' : '');
}
function ksEsBaris_(g) {
  const dua = g.b.length && g.k.length, hari = g.g ? ", beda " + g.g + " hari" : "", tombol = function (aksi, teks, maju) { return '<button class="ks-btn-kecil' + (maju ? ' ks-btn-maju' : '') + '" type="button" data-es="' + aksi + '" data-n="' + ksEsc_(ksEsKunci_(g)) + '">' + teks + '</button>'; };
  const t = g.s === "ok" ? ["", (g.k.some(function (x) { return KS_ES_BARU[x.id]; }) ? "Baru dicatat, cocok" : "Cocok") + hari] : g.s === "kel" ? ["kel", "Kelompok" + hari] : g.s === "man" ? ["man", "Dipasangkan"] : ["lihat", dua ? "Mungkin pasangan" : g.b.length ? "Belum ketemu" : "Belum ada di bank"];
  const aksi = g.s === "man" ? tombol("lepas", "Lepas") : g.s !== "lihat" ? "" : dua ? tombol("ya", "Pasangkan", true) + tombol("pilih", "Pilih lain")
    : g.b.length ? (KS_DATA.tertutup ? '<small>Bulan ini sudah ditutup</small>' : tombol("catat", "Catat ke buku kas", true)) + tombol("pilih", "Pilih sendiri") : tombol("pilih", "Pilih sendiri");
  return '<div class="es-brs" data-k="' + ksEsc_(ksEsKunci_(g)) + '"><div class="es-sisi">' + ksEsSisi_(g, "b") + '</div><div class="es-tengah"><span class="es-tanda ' + t[0] + '">' + t[1] + '</span>' + aksi + '</div><div class="es-sisi">' + ksEsSisi_(g, "k") +
    (g.s === "lihat" && g.ket ? '<p class="es-ket">' + ksEsc_(g.ket.charAt(0).toUpperCase() + g.ket.slice(1)) + '</p>' : '') + '</div></div>';
}
function ksEsKabar_(teks, galat) { KS_ES_PESAN = teks ? { teks: teks, galat: !!galat } : null; const el = document.getElementById("es-pesan"); if (el) { el.textContent = teks || ""; el.className = "es-pesan" + (teks ? (galat ? " galat" : "") : " hidden"); } }

function ksEsKlik_(e) {
  const b = e.target.closest ? e.target.closest("button[data-es]") : null; if (!b) return;
  const a = b.dataset.es, n = b.dataset.n, c = KS_ES[KS_BULAN], r = c && ksEsRek_(c.d), g = r && r.ada ? r.grup.filter(function (x) { return ksEsKunci_(x) === n; })[0] : null;
  if (a === "muat") { ksEsMuat_(KS_BULAN); ksEsRender_(); return; }
  if (a === "unggah") { ksEsPilihBerkas_(); return; }
  if (a === "bulan") { ksBukaBulan_(n); return; }
  if (a === "rek") { KS_ES_REK = n; ksEsKabar_(""); ksEsRender_(); return; }
  if (a === "saring") { KS_ES_SARING = n; ksEsIsi_(); return; }
  if (a === "lipat") { KS_ES_BUKA[n] = !KS_ES_BUKA[n]; ksEsIsi_(); return; }
  if (a === "hapus") { ksEsHapus_(r); return; }
  if (!g || KS_ES_SIBUK) return;
  if (a === "catat") { ksEsCatat_(r, g.b[0]); return; }
  if (a === "pilih") { ksEsPilih_(r, g); return; }
  const id = function (x) { return x.id; };
  b.disabled = true; b.textContent = "Menyimpan...";
  (a === "ya" ? ksEsTulis_("pasangkanEStatement", { akun: r.akun, mutasi: g.b.map(id), kas: g.k.map(id) }) : ksEsTulis_("lepasPasanganEStatement", { id: g.id })).then(function (h) { ksEsKabar_(h === true ? "" : h, true); ksEsRender_(); });
}
/** Satu tulisan pada satu waktu. -> Promise true | sebab gagal. Jawabannya memuat lembar bulan itu yang segar. */
function ksEsTulis_(aksi, isi) {
  if (KS_ES_SIBUK) return Promise.resolve("Yang sebelumnya masih diproses. Tunggu sebentar.");
  KS_ES_SIBUK = true; const p = Object.assign({ aksi: aksi, bulan: KS_BULAN }, isi); p.idPermintaan = rjdKunciIsian_("ks-es", p);
  return ksKirim_(aksi, { data: p }).then(function (d) {
    KS_ES_SIBUK = false; rjdKunciLepas_("ks-es"); ksEsBasi_(); if (d.lembar) KS_ES[d.lembar.bulan] = { d: d.lembar, t: Date.now() }; else ksEsMuat_(KS_BULAN);
    ksEsGambar_(); return true;
  }).catch(function (e) {
    KS_ES_SIBUK = false; if (e && e.server) { rjdKunciLepas_("ks-es"); return e.message; }
    ksEsBasi_(); ksEsMuat_(KS_BULAN); ksEsRender_();   // mungkin tersimpan, mungkin tidak: yang tampil dibaca ulang
    return "Jawaban server tidak sampai. Daftarnya dimuat ulang; periksa dulu sebelum mencoba lagi.";
  });
}

/** Kartu memilih pasangan: yang tampil hanya baris yang belum punya pasangan. */
function ksEsPilih_(r, g) {
  const dariBank = g.b.length > 0, tetap = dariBank ? g.b : g.k, sisi = dariBank ? "k" : "b", target = ksEsJml_(tetap), t0 = tetap[0].t, jauh = function (x) { return Math.abs(Date.parse(x.t) - Date.parse(t0)); };
  const calon = (dariBank ? r.calonBuku : r.calonBank).slice().sort(function (p, q) { return (Math.round(q.n * 100) === target) - (Math.round(p.n * 100) === target) || (q.n * target > 0) - (p.n * target > 0) || jauh(p) - jauh(q); });
  const terpilih = function () { return Array.prototype.map.call(document.querySelectorAll("#rjd-ml .es-pil input:checked"), function (c) { return calon[Number(c.value)]; }); };
  const kurang = function () { return target - ksEsJml_(terpilih()); }, pas = function () { return terpilih().length > 0 && Math.abs(kurang()) < 100; };
  const el = rjdKartu_({ id: "es-form-pilih", judul: dariBank ? "Pilih pasangannya di buku kas" : "Pilih pasangannya di e-statement", ket: "Boleh lebih dari satu. Yang tampil hanya baris yang belum punya pasangan.", utama: true, tombol: "Pasangkan", tidak: "Batal", fokus: false,
    periksa: function () { return !terpilih().length ? "Pilih dulu pasangannya." : pas() ? "" : "Jumlahnya belum pas, masih beda " + ksEsRp_(Math.abs(kurang()) / 100) + "."; },
    kirim: function () { const a = terpilih().map(function (x) { return x.id; }), id = tetap.map(function (x) { return x.id; }); return ksEsTulis_("pasangkanEStatement", { akun: r.akun, mutasi: dariBank ? id : a, kas: dariBank ? a : id }); },
    diLuar: function (t) { ksEsKabar_(t, true); } });
  el.querySelector(".rjd-ml-aksi").insertAdjacentHTML("beforebegin", '<div id="es-pilih"><input type="hidden" id="es-pilih-ada" data-awal="" value=""><div class="es-brk">' + tetap.map(function (x) { return ksEsTr_(x, true); }).join("") + '</div>' +
    (calon.length ? '<div class="es-calon">' + calon.map(function (x, i) { return '<label class="es-pil"><input type="checkbox" value="' + i + '"' + (g[sisi].some(function (y) { return y.id === x.id; }) ? ' checked' : '') + '>' + ksEsTr_(x, true) + '</label>'; }).join("") + '</div>'
      : '<p class="es-ket">' + (dariBank ? 'Semua baris buku kas akun ini sudah punya pasangan.' : 'Semua transaksi bank rekening ini sudah punya pasangan.') + '</p>') + '<div class="es-hit" role="status"></div></div>');
  const hitung = function () { const h = el.querySelector(".es-hit"), k = kurang(); h.classList.toggle("ok", pas()); h.innerHTML = '<span>' + (pas() ? 'Jumlahnya pas' : terpilih().length ? 'Masih beda' : 'Yang dicari') + '</span><span>' + (pas() ? '' : ksEsRp_(terpilih().length ? Math.abs(k) / 100 : target / 100)) + '</span>'; };
  document.getElementById("es-pilih").addEventListener("change", function () { document.getElementById("es-pilih-ada").value = terpilih().length || ""; rjdMlPesan_(""); hitung(); }); hitung();
}
function ksEsHapus_(r) {
  rjdKartu_({ id: "es-form-hapus", judul: "Hapus e-statement " + r.nama, siapa: ksEsc_(ksNamaBulan(KS_BULAN)), ket: "Transaksi bank bulan ini tidak tampil lagi dan pasangan yang dipilih sendiri ikut lepas. Buku kas tidak berubah, dan PDF-nya bisa diunggah lagi.", bahaya: true, tombol: "Hapus", tidak: "Batal",
    kirim: function () { return ksEsTulis_("batalkanEStatement", { id: r.id }).then(function (h) { if (h === true) ksEsKabar_("E-statement " + r.nama + " " + ksNamaBulan(KS_BULAN) + " dihapus."); return h; }); }, diLuar: function (t) { ksEsKabar_(t, true); } });
}

// ---------- mencatat ke buku kas ----------
/** Form Catat transaksi yang biasa, terisi dari transaksi bank. Kategorinya sengaja dikosongkan, dan Simpan tetap ditekan orang. */
function ksEsCatat_(r, x) {
  if (KS_ES_ASAL && !KS_SIBUK && KS_ES_ASAL.sidik === ksEsSidik_()) ksFormKosongkan_();   // yang tadi dibuka dari sini lalu ditutup tanpa diisi: tidak ada ketikan orang yang hilang
  if (!ksFormLepas_()) return;
  const el = function (id) { return document.getElementById(id); }, akun = el("ks-in-akun"), tgl = el("ks-in-tanggal"), kat = el("ks-in-kategori"), form = el("ks-form-wrap").querySelector(".ks-form");
  const lama = akun.value, arah = document.querySelector('input[name="ks-arah"][value="' + (x.n < 0 ? "Keluar" : "Masuk") + '"]');
  arah.checked = true; ksFormArahBerubah(); akun.value = r.akun; tgl.value = x.t; tgl.dataset.bawaan = ""; el("ks-in-jumlah").value = ksRp(Math.abs(x.n)); el("ks-in-ket").value = x.j;
  if (kat) { kat.value = ""; kat.dispatchEvent(new Event("change", { bubbles: true })); ksKatSinkron_(true); }
  KS_ES_ASAL = { akun: lama, sidik: ksEsSidik_() };
  const a = document.createElement("div"); a.id = "es-asal"; form.parentNode.insertBefore(a, form);
  a.innerHTML = '<b>Dari e-statement ' + ksEsc_(r.nama) + '</b>' + ksEsc_(ksTgl(x.t)) + ' &middot; ' + ksEsc_(x.j) + ' &middot; ' + ksEsRp_(Math.abs(x.n)) + (x.n < 0 ? ' keluar' : ' masuk') +
    '<br>' + (x.n < 0 ? 'Tanggal, akun, dan jumlah sudah terisi. Kategorinya dipilih sendiri.' : 'Pembayaran invoice dari klien dicatat di halaman Invoice, bukan di sini.');
  ksCatatLabel_(); ksCatatBuka_();
}
function ksEsSidik_() { return ["tanggal", "akun", "jumlah", "ket", "pihak", "ref", "kategori"].map(function (k) { const x = document.getElementById("ks-in-" + k); return x ? x.value : ""; }).join("|") + "|" + (KS_BUKTI || KS_BUKTI_JALAN ? 1 : 0); }
/** Dipanggil ksFormKosongkan_: isiannya bukan lagi milik transaksi bank itu. Akun dan tanggal kembali seperti sebelum diisi dari sini. */
function ksEsAsalLepas_() {
  const a = document.getElementById("es-asal"); if (a) a.remove(); if (!KS_ES_ASAL) return;
  const akun = document.getElementById("ks-in-akun"); if (akun && KS_ES_ASAL.akun) akun.value = KS_ES_ASAL.akun;
  KS_ES_ASAL = null; document.getElementById("ks-in-tanggal").value = ""; ksTanggalBawaan_();
}
/** Dipanggil ksSimpan sesudah server menerima, sebelum formnya dikosongkan. true = dibuka dari tab ini, jadi formnya ditutup lagi dan kabarnya
 *  ("Tercatat: ...") tampil melayang. */
function ksEsTercatat_(res) { if (!KS_ES_ASAL) return false; if (res && res.id) KS_ES_BARU[res.id] = true; return true; }

// ---------- unggah ----------
function ksEsPilihBerkas_() {
  let i = document.getElementById("es-berkas");
  if (!i) {
    i = document.createElement("input"); i.type = "file"; i.id = "es-berkas"; i.multiple = true; i.accept = ".pdf,application/pdf"; i.hidden = true; i.setAttribute("aria-label", "PDF e-statement"); document.body.appendChild(i);
    i.addEventListener("change", function () { const a = Array.from(i.files || []); i.value = ""; if (a.length) ksEsUnggah_(a); });
  }
  i.click();
}
/** Membaca semua berkas di browser, menanyakan keadaannya ke server, lalu menunggu orang menekan Simpan. */
function ksEsUnggah_(berkas) {
  const U = KS_ES_BERKAS = { item: berkas.map(function (f) { return { nama: f.name, status: "baca" }; }), akun: {} };
  rjdKartu_({ id: "es-form-unggah", judul: "Unggah e-statement", utama: true, tombol: "Simpan", tidak: "Batal", fokus: false, periksa: function () { return ksEsSebabUnggah_(U); }, kirim: function () { return ksEsSimpan_(U); }, diLuar: function (t) { ksEsKabar_(t, true); } });
  document.querySelector("#rjd-ml .rjd-ml-aksi").insertAdjacentHTML("beforebegin", '<input type="hidden" data-awal="" value="1"><div id="es-unggah" aria-live="polite"></div>');   // isian terselubung: ketukan di luar kartu tidak membuang berkas yang sudah dibaca
  document.getElementById("es-unggah").addEventListener("change", function (e) {
    const x = e.target; if (x.dataset.rek) U.akun[x.dataset.rek] = x.value; else if (x.dataset.i) U.item[Number(x.dataset.i)].ganti = x.checked;
    rjdMlPesan_(""); ksEsTombolUnggah_(U);
  });
  ksEsKartuUnggah_(U);
  berkas.reduce(function (rantai, f, i) {   // satu per satu: HP lama tidak membuka belasan PDF sekaligus
    return rantai.then(function () { return f.arrayBuffer(); }).then(function (b) { return ksEsBacaPdf_(new Uint8Array(b)); }).then(function (E) {
      Object.assign(U.item[i], { status: "periksa", noRek: E.noRek, bulan: E.bulan, isi: { noRek: E.noRek, bulan: E.bulan, awal: E.awal, akhir: E.akhir, masuk: E.masuk, nMasuk: E.nMasuk, keluar: E.keluar, nKeluar: E.nKeluar, berkas: f.name,
        baris: E.baris.map(function (x) { return [x.tgl, x.jenis, x.ket.join("\n"), x.cbg, x.sen, x.saldo]; }) } });
    }).catch(function (e) { Object.assign(U.item[i], { status: "tolak", pesan: (e && e.pdf && e.message) || "Berkasnya tidak bisa dibuka.", bulan: e && e.hasil && e.hasil.bulan }); }).then(function () { ksEsKartuUnggah_(U); });
  }, Promise.resolve()).then(function () {
    const a = U.item.filter(function (x) { return x.isi; }); if (!a.length || KS_ES_BERKAS !== U) return;
    return ksKirim_("getPeriksaEStatement", { data: { dokumen: a.map(function (x) { return x.isi; }) } }).then(function (d) {
      if (!Array.isArray(d.hasil)) throw new Error("Server belum mengenal e-statement.");
      a.forEach(function (x, i) { Object.assign(x, d.hasil[i]); if (x.status === "akun" && x.saran) U.akun[x.noRek] = x.saran; });
    }).catch(function (e) { const t = ksEsJaringan_(e) ? "Sambungan ke server terputus. Tutup kartu ini, lalu unggah lagi." : String((e && e.message) || e); a.forEach(function (x) { x.status = "tolak"; x.pesan = t; }); }).then(function () { ksEsKartuUnggah_(U); });
  });
}
function ksEsKartuBuka_(U) { const el = document.getElementById("rjd-ml"); return KS_ES_BERKAS === U && el && el.open && document.getElementById("es-unggah"); }
function ksEsKartuUnggah_(U) {
  const el = ksEsKartuBuka_(U), sudah = {}; if (!el) return;
  const T = { baca: ["kel", "Membaca"], periksa: ["kel", "Memeriksa"], siap: ["", "Siap disimpan"], akun: ["", "Siap disimpan"], sudah: ["kel", "Sudah ada"], ganti: ["man", "Isinya berbeda"], tolak: ["lihat", "Ditolak"] };
  el.innerHTML = U.item.map(function (x, i) {
    const t = T[x.status] || T.tolak, baik = x.status === "siap" || x.status === "akun"; let ket = x.pesan || "", bawah = "";
    if (baik) ket = x.jumlah + " transaksi. Jumlah transaksi, total, dan saldo akhirnya sama dengan cetakan BCA.";
    if (x.status === "akun" && !sudah[x.noRek]) {   // satu pertanyaan per rekening, bukan per berkas
      sudah[x.noRek] = true;
      bawah = '<label class="es-tanya">Rekening ' + ksEsc_(x.noRek) + ' ini akun kas yang mana?<select data-rek="' + ksEsc_(x.noRek) + '"><option value="">Pilih akun</option>' + (x.pilihan || []).map(function (p) { return '<option value="' + ksEsc_(p[0]) + '"' + (U.akun[x.noRek] === p[0] ? ' selected' : '') + '>' + ksEsc_(p[1]) + '</option>'; }).join("") +
        '</select>' + (U.akun[x.noRek] ? '<small>Terisi karena saldo akhirnya sama dengan akun itu di buku kas. Ditanyakan sekali saja.</small>' : '<small>Ditanyakan sekali saja.</small>') + '</label>';
    }
    if (x.status === "ganti") bawah = '<label class="es-tanya es-centang"><input type="checkbox" data-i="' + i + '"' + (x.ganti ? ' checked' : '') + '> Ganti dengan berkas ini</label>';
    if (x.awas) bawah += '<small class="es-merah">' + ksEsc_(x.awas) + '</small>';
    const nama = x.nama && x.bulan && x.noRek ? (x.akun && KS_DATA ? ksNamaAkun(x.akun) : "Rekening " + x.noRek) + ", " + ksNamaBulan(x.bulan) : x.nama;
    return '<div class="es-brk' + (x.status === "tolak" ? ' tolak' : '') + '"><b>' + ksEsc_(nama) + '<span class="es-tanda ' + t[0] + '">' + t[1] + '</span></b><small>' + ksEsc_(ket) + '</small>' + bawah + '</div>';
  }).join("");
  ksEsTombolUnggah_(U);
}
function ksEsSiap_(U) { return U.item.filter(function (x) { return x.status === "siap" || x.status === "akun" || (x.status === "ganti" && x.ganti); }); }
function ksEsJalanUnggah_(U) { return U.item.some(function (x) { return x.status === "baca" || x.status === "periksa"; }); }
function ksEsTombolUnggah_(U) {
  const b = document.querySelector('#rjd-ml .rjd-ml-aksi [type="submit"]'), n = ksEsSiap_(U).length; if (!b) return;
  b.disabled = ksEsJalanUnggah_(U) || !n; b.textContent = n ? "Simpan " + n + " e-statement" : "Simpan";
}
function ksEsSebabUnggah_(U) {
  const a = ksEsSiap_(U), dipakai = {}; let sebab = !a.length || ksEsJalanUnggah_(U) ? "Belum ada yang bisa disimpan." : "";
  a.forEach(function (x) { if (x.status !== "akun" || sebab) return; const k = U.akun[x.noRek]; if (!k) sebab = "Pilih dulu akun kas untuk rekening " + x.noRek + "."; else if (dipakai[k] && dipakai[k] !== x.noRek) sebab = "Dua rekening tidak bisa memakai akun kas yang sama."; dipakai[k] = x.noRek; });
  return sebab;
}
function ksEsSimpan_(U) {
  if (KS_ES_SIBUK) return Promise.resolve("Yang sebelumnya masih diproses. Tunggu sebentar.");
  const a = ksEsSiap_(U), p = { dokumen: a.map(function (x) { const d = Object.assign({}, x.isi); if (x.status === "akun") d.akun = U.akun[x.noRek]; if (x.status === "ganti") d.ganti = true; return d; }) }; p.idPermintaan = rjdKunciIsian_("ks-es-unggah", p);
  KS_ES_SIBUK = true;
  return ksKirim_("simpanEStatement", { data: p }).then(function (d) {
    KS_ES_SIBUK = false; rjdKunciLepas_("ks-es-unggah"); KS_ES = {}; ksEsBasi_(); KS_ES_SARING = "lihat"; KS_ES_CARI = "";
    ksEsKabar_(d.disimpan + " e-statement tersimpan.");
    if (a.some(function (x) { return x.bulan === KS_BULAN; })) { ksEsMuat_(KS_BULAN); ksEsGambar_(); } else ksBukaBulan_(d.bulan);
    return true;
  }).catch(function (e) {
    KS_ES_SIBUK = false; if (e && e.server) { rjdKunciLepas_("ks-es-unggah"); return e.message; }
    return "Jawaban server tidak sampai. Tekan Simpan sekali lagi: yang sudah tersimpan tidak disimpan dua kali.";
  });
}

/* ---- 3. TANDA DI TAB LAIN ----------------------------------------------------------------------------------------------------------------------
 * Hanya tanda baca. Di HP kolom Akun tidak tampil, jadi tandanya ditulis dua kali dan CSS menampilkan salah satunya (@container kasbuku). */
const KS_ES_IKON = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5l3.3 3.3L13 5"/></svg>';
/** Dipanggil ksRenderBuku_ dan saat e-statementnya tiba. */
function ksEsTandaBuku_() {
  const el = document.getElementById("ks-buku"); if (!el) return;
  el.querySelectorAll(".es-cek, .es-tak, .es-strip").forEach(function (x) { x.remove(); });
  const c = KS_ES[KS_BULAN]; if (!c || c.basi || !ksEsBoleh_()) return;
  const ada = c.d.rek.filter(function (r) { return r.ada; }), tanda = c.d.tanda || {}; let n = 0, belum = 0;
  el.querySelectorAll("tr.ks-r").forEach(function (tr) {
    const t = tanda[tr.dataset.id]; if (t === undefined) return; n++; if (t !== 1) belum++;
    const h = t === 1 ? '<span class="es-cek" role="img" aria-label="Ada di e-statement" title="Ada di e-statement">' + KS_ES_IKON + '</span>' : '<span class="es-tak">' + (t ? 'Perlu dilihat' : 'Belum ada di bank') + '</span>';
    tr.querySelector(".ks-td-akun").insertAdjacentHTML("beforeend", h); tr.querySelector(".ks-td-rinci").insertAdjacentHTML("beforeend", h.replace('class="', 'class="es-hp '));
  });
  const ringkas = el.querySelector(".ks-bk-ringkas"); if (!n || !ringkas) return;
  ringkas.insertAdjacentHTML("afterend", '<div class="es-strip"><span><b>E-statement ' + (ada.length < c.d.rek.length ? ksEsc_(ada.map(function (r) { return r.nama; }).join(" dan ")) + ' ' : '') + ksEsc_(ksNamaBulan(KS_BULAN).split(" ")[0]) + ' sudah diunggah.</b> ' +
    (belum ? (n - belum) + ' dari ' + n + ' baris bank di daftar ini ada di e-statement, ' + belum + ' belum.' : 'Semua ' + n + ' baris bank di daftar ini ada di e-statement.') + '</span><button class="ks-btn-kecil" type="button" onclick="ksEsBukaRek_()">Lihat di E-statement</button></div>');
}
/** Membuka tab ini di satu rekening (kosong = yang terakhir dilihat). */
function ksEsBukaRek_(akun) { if (akun) KS_ES_REK = akun; KS_ES_SARING = "lihat"; KS_ES_CARI = ""; ksEsKabar_(""); ksPilihTab("es"); }

/** Saldo rekening di Tutup bulan. Hanya kotak yang KOSONG dan belum pernah disimpan yang diisi; begitu orang mengetik, kotak itu miliknya. */
function ksEsTutup_() {
  const el = document.getElementById("ks-rekon"), c = KS_ES[KS_BULAN]; if (!el || !el.firstChild) return;
  if (!el.dataset.es) { el.dataset.es = "1"; el.addEventListener("input", function (e) { if (e.target.matches("input[data-akun]")) { delete e.target.dataset.es; e.target.dataset.sentuh = "1"; ksEsTutup_(); } }); }
  if (!c || !ksEsBoleh_()) return;
  const arus = (KS_DATA.arusKas || []).filter(function (x) { return x.bulan === KS_BULAN; })[0], diisi = [];
  c.d.rek.forEach(function (r) {
    const i = r.ada ? el.querySelector('input[data-akun="' + r.akun + '"]') : null; if (!i) return;
    const td = i.closest("tr").children, awal = i.getAttribute("data-awal") || ""; if (!i.esAsli) i.esAsli = [td[3].className, td[3].innerHTML, td[4].innerHTML];
    if (!i.value.trim() && !awal && !i.dataset.sentuh) { i.value = ksRp(r.saldoAkhir); i.dataset.es = "1"; }
    const milik = i.dataset.es === "1", buku = (arus && arus.perAkunAkhir[r.akun]) || 0, tersimpan = !!awal && !i.dataset.sentuh, beda = Math.round(((milik ? r.saldoAkhir : Number(awal)) - buku) * 100) / 100;
    const sebab = (milik || tersimpan) && beda ? '<button class="es-lipat" type="button" onclick="ksEsBukaRek_(\'' + ksEsc_(r.akun) + '\')">Lihat penyebabnya</button>' : '';
    if (milik) diisi.push(r.nama);
    td[3].className = milik ? "ks-td-rp " + (beda ? "ks-min" : "ks-plus") : i.esAsli[0]; td[3].innerHTML = (milik ? ksRp(beda) : i.esAsli[1]) + (sebab ? '<br>' + sebab : ''); td[4].innerHTML = milik ? '<span class="ks-sub">belum disimpan</span>' : i.esAsli[2];
    td[2].querySelectorAll(".es-dari").forEach(function (x) { x.remove(); });
    const v = ksParseRp_(i.value), sama = i.value.trim() && Math.round(v * 100) === Math.round(r.saldoAkhir * 100);
    i.insertAdjacentHTML("afterend", '<small class="es-dari">' + (milik ? 'Dari e-statement ' + ksEsc_(r.nama) : sama ? 'Sama dengan e-statement' : 'Di e-statement: ' + ksRp(r.saldoAkhir)) + '</small>' +
      (milik || sebab ? '<small class="es-dari es-sel-hp"><span class="' + (beda ? 'ks-min' : 'ks-plus') + '">Selisih ' + ksRp(beda) + '</span> ' + sebab + '</small>' : ''));
  });
  const lama = document.getElementById("es-kabar"), info = el.querySelector(".ks-info"); if (lama) lama.remove();
  if (diisi.length && info) info.insertAdjacentHTML("afterend", '<p class="es-kabar" id="es-kabar"><b>Saldo ' + ksEsc_(diisi.join(" dan ")) + ' diisi dari e-statement ' + ksEsc_(ksNamaBulan(KS_BULAN).split(" ")[0]) + '.</b> Periksa dulu, lalu tekan Simpan rekonsiliasi. Akun lain tetap diisi sendiri.</p>');
}
