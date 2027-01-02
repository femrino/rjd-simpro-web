/**
 * simpro-isi-dokumen.js -- tulisan dokumen -> HTML (2 Jan 2027, dipindah dari simpro-dokumen.js supaya portal karyawan memakai penggambar yang sama). Gayanya simpro-isi-dokumen.css.
 * Dimuat sebelum simpro-dokumen.js dan simpro-portal-karyawan.js. Hasilnya dipasang di dalam .lh-app .dk-isi. Tandanya: ## judul, - butir, 1. nomor, **tebal**, | tabel |, ``` blok, dan ```bagan.
 */
(function () {
"use strict";
const e = s => String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"), N = s => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");

/* ============================================================ tulisan -> HTML. Semuanya di-escape dulu; tag di dalam dokumen tampil sebagai tulisan */
const baris1 = t => e(t).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>"), selT = b => b.trim().replace(/^\||\|$/g, "").split("|").map(x => x.trim());
function dkTabel_(b) {
  const K = selT(b[0]), R = b.slice(2).map(selT), polos = t => t.replace(/\*\*/g, ""), P = K.map((k, i) => Math.max(...R.map(r => polos(r[i] || "").length), 1)), angka = K.map((k, i) => R.some(r => r[i]) && R.every(r => !r[i] || /^(Rp )?[\d.,%]+$/.test(polos(r[i]))));
  const pendek = P.reduce((a, x) => a + x, 0) <= 34;   // muat di 360 px; selebihnya jadi kartu per baris (CSS .dk-tp)
  return `<div class="dk-tb${pendek ? "" : " dk-tp"}"><table><thead><tr>${K.map((k, i) => `<th${angka[i] && i ? ' class="lh-k"' : ""}>${baris1(k)}</th>`).join("")}</tr></thead><tbody>${R.map(r => {
    if (r[0] && K.length > 1 && r.slice(1).every(x => !x)) return `<tr class="dk-kel"><td colspan="${K.length}">${baris1(r[0])}</td></tr>`;
    return `<tr${r[0] ? "" : ' class="dk-lnj"'}>${K.map((k, i) => `<td data-k="${e(polos(k))}"${angka[i] && i ? ' class="lh-k"' : ""}${r[i] ? "" : " data-kosong"}>${!i && angka[0] && k ? `<span class="dk-kk">${e(k)} </span>` : ""}${baris1(r[i] || "")}</td>`).join("")}</tr>`; }).join("")}</tbody></table></div>`;
}
/** Dua spasi (atau satu tab) = satu tingkat di bawahnya. "Jabatan | keterangan"; keterangan "belum ada", "sementara", atau "calon" digambar bergaris putus. */
function dkBagan_(b) {
  const akar = { a: [], t: -1 }, tumpuk = [akar];
  b.filter(x => x.trim()).forEach(x => { const t = Math.floor(x.replace(/\t/g, "  ").match(/^ */)[0].length / 2), s = x.trim().split(/\s*\|\s*/), n = { j: s[0], k: s.slice(1).join(", "), a: [] }; while (tumpuk.length > 1 && tumpuk[tumpuk.length - 1].t >= t) tumpuk.pop(); n.t = t; tumpuk[tumpuk.length - 1].a.push(n); tumpuk.push(n); });
  const daun = n => n.t >= 2 || !n.a.length ? 1 : n.a.reduce((s, x) => s + daun(x), 0);
  const g = a => `<ul>${a.map(n => `<li style="--n:${daun(n)}"><div class="dk-kt${/belum ada|sementara|calon/i.test(n.k) ? " dk-ksg" : ""}"><b>${baris1(n.j)}</b>${n.k ? `<small>${baris1(n.k)}</small>` : ""}</div>${n.a.length ? g(n.a) : ""}</li>`).join("")}</ul>`;
  return akar.a.length ? `<div class="dk-bg">${g(akar.a)}</div>` : "";
}
function dkGambar_(isi) {
  const b = String(isi || "").replace(/\r\n?/g, "\n").split("\n"), o = []; let i = 0;
  const ambil = f => { const a = []; while (i < b.length && f(b[i])) a.push(b[i++]); return a; }, butir = x => /^\s*[-*] /.test(x), nomor = x => /^\s*\d+[.)] /.test(x), tabel = x => /^\s*\|/.test(x);
  while (i < b.length) {
    const x = b[i];
    if (!x.trim()) { i++; continue; }
    if (/^```/.test(x)) { const jenis = N(x.slice(3)); i++; const a = ambil(y => !/^```/.test(y)); i++; o.push(jenis === "bagan" ? dkBagan_(a) : `<pre>${e(a.join("\n"))}</pre>`); continue; }
    const h = x.match(/^(#{1,4})\s+(.*)$/); if (h) { i++; const t = h[1].length > 2 ? "h4" : "h3"; o.push(`<${t}>${baris1(h[2])}</${t}>`); continue; }
    if (/^\s*(---+|\*\*\*+)\s*$/.test(x)) { i++; o.push("<hr>"); continue; }
    if (tabel(x)) { const a = ambil(tabel); o.push(a.length > 2 && /^\s*\|[\s:|-]+\|?\s*$/.test(a[1]) ? dkTabel_(a) : `<p>${a.map(baris1).join("<br>")}</p>`); continue; }
    if (butir(x)) { o.push(`<ul>${ambil(butir).map(y => `<li>${baris1(y.replace(/^\s*[-*] /, ""))}</li>`).join("")}</ul>`); continue; }
    if (nomor(x)) { o.push(`<ol start="${parseInt(x.trim(), 10)}">${ambil(nomor).map(y => `<li>${baris1(y.replace(/^\s*\d+[.)] /, ""))}</li>`).join("")}</ol>`); continue; }
    o.push(`<p>${ambil(y => y.trim() && !/^(```|#{1,4}\s)/.test(y) && !butir(y) && !nomor(y) && !tabel(y)).map(baris1).join("<br>")}</p>`);
  }
  return o.join("");
}

window.dkGambar_ = dkGambar_;
})();
