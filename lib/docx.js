// "Style-by-example" DOCX engine.
// 1. analyzeTemplate(): splits a .docx body into numbered blocks (paragraphs / tables)
//    and describes them so the AI can see the template's structure.
// 2. renderDocument(): the AI answers with a list of blocks, each one saying
//    "like block N" + new text/rows. We clone block N's XML (its paragraph
//    properties, run formatting, numbering, table borders, shading, widths...)
//    and swap in the new text. Header, footer, logo, styles, margins stay untouched.
import { readZip, writeZip } from "./zip.js";

// ---------- small XML helpers ----------
const decode = (s) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
   .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
   .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
   .replace(/&amp;/g, "&");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// characters that are illegal in XML 1.0
const clean = (s) => String(s ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");

/** Top-level child elements of xml between [from, to). */
export function children(xml, from = 0, to = xml.length) {
  const out = [];
  const openRe = /<([A-Za-z_][\w.-]*:?[\w.-]*)(\s[^>]*?)?(\/?)>/y;
  let i = from;
  while (i < to) {
    const lt = xml.indexOf("<", i);
    if (lt < 0 || lt >= to) break;
    if (xml[lt + 1] === "/" || xml[lt + 1] === "?" || xml[lt + 1] === "!") {
      i = xml.indexOf(">", lt) + 1; continue;
    }
    openRe.lastIndex = lt;
    const m = openRe.exec(xml);
    if (!m) { i = lt + 1; continue; }
    const name = m[1];
    if (m[3] === "/") { out.push({ name, xml: m[0], start: lt, end: openRe.lastIndex }); i = openRe.lastIndex; continue; }
    // find matching close, counting nested same-name elements
    const re = new RegExp(`<(/?)${name.replace(/[.:]/g, "\\$&")}(?=[\\s>/])[^>]*?(/?)>`, "g");
    re.lastIndex = openRe.lastIndex;
    let depth = 1, mm, end = to;
    while ((mm = re.exec(xml))) {
      if (mm[1] === "/") { if (--depth === 0) { end = re.lastIndex; break; } }
      else if (mm[2] !== "/") depth++;
    }
    out.push({ name, xml: xml.slice(lt, end), start: lt, end, innerStart: openRe.lastIndex });
    i = end;
  }
  return out;
}

const inner = (el) => {
  const sc = el.xml.match(/^<([\w:.-]+)([^>]*?)\/>$/);
  if (sc) return { open: `<${sc[1]}${sc[2]}>`, body: "", close: `</${sc[1]}>` };
  const openEnd = el.xml.indexOf(">") + 1;
  const closeStart = el.xml.lastIndexOf("</");
  return { open: el.xml.slice(0, openEnd), body: el.xml.slice(openEnd, closeStart), close: el.xml.slice(closeStart) };
};

export function paraText(pXml) {
  let t = "";
  const re = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:t\/>|<w:tab\/>|<w:br(?:\s[^>]*)?\/>|<w:delText[\s\S]*?<\/w:delText>/g;
  let m;
  while ((m = re.exec(pXml))) {
    if (m[0].startsWith("<w:delText")) continue;
    if (m[0] === "<w:tab/>") t += "\t";
    else if (m[0].startsWith("<w:br")) t += "\n";
    else if (m[1] !== undefined) t += decode(m[1]);
  }
  return t;
}

const isBoldRPr = (rPr) => /<w:b(?:\s+w:val="(?:1|true|on)")?\s*\/>/.test(rPr || "");
const runs = (pXml) => [...pXml.matchAll(/<w:r(?:\s[^>]*)?>([\s\S]*?)<\/w:r>/g)].map((m) => m[1]);
const getRPr = (runBody) => (runBody.match(/<w:rPr>[\s\S]*?<\/w:rPr>/) || [""])[0];

/** Teks dengan **...** di sekitar bagian tebal (untuk paragraf label tebal + isi biasa). */
function markSegments(segs) {
  const merged = [];
  for (const x of segs) {
    const last = merged[merged.length - 1];
    if (last && last.b === x.b) last.t += x.t; else merged.push({ ...x });
  }
  return merged.map((x) => {
    if (!x.b || !x.t.trim()) return x.t;
    const lead = x.t.match(/^\s*/)[0], trail = x.t.match(/\s*$/)[0];
    return `${lead}**${x.t.trim()}**${trail}`;
  }).join("");
}

function paraInfo(pXml, styleNames) {
  const pPr = (pXml.match(/<w:pPr>[\s\S]*?<\/w:pPr>/) || [""])[0];
  const styleId = (pPr.match(/<w:pStyle w:val="([^"]+)"/) || [])[1];
  const align = (pPr.match(/<w:jc w:val="([^"]+)"/) || [])[1];
  const list = /<w:numPr>/.test(pPr);
  const textRuns = runs(pXml).filter((r) => /<w:t[\s>]/.test(r));
  const bold = textRuns.length > 0 && textRuns.every((r) => isBoldRPr(getRPr(r)));
  const sizeM = (textRuns[0] && getRPr(textRuns[0]).match(/<w:sz w:val="(\d+)"/)) || pPr.match(/<w:sz w:val="(\d+)"/);
  const segs = textRuns.map((r) => ({ t: paraText(r), b: isBoldRPr(getRPr(r)) })).filter((x) => x.t);
  const mixed = segs.some((x) => x.b && x.t.trim()) && segs.some((x) => !x.b && x.t.trim());
  return {
    text: paraText(pXml),
    marked: mixed ? markSegments(segs) : undefined,
    italic: textRuns.length > 0 && textRuns.every((r) => /<w:i(?:\s+w:val="(?:1|true|on)")?\s*\/>/.test(getRPr(r))),
    style: styleId ? styleNames[styleId] || styleId : undefined,
    align: align === "both" ? "justify" : align === "start" ? "left" : align === "end" ? "right" : align,
    list,
    bold,
    size: sizeM ? +sizeM[1] / 2 : undefined,
    image: /<w:drawing|<w:pict|<v:shape|<w:object/.test(pXml),
  };
}

function tableInfo(tblXml, styleNames) {
  const { body } = inner({ xml: tblXml });
  const rows = children(body).filter((c) => c.name === "w:tr").map((tr) =>
    children(inner(tr).body).filter((c) => c.name === "w:tc").map((tc) => {
      const ps = children(inner(tc).body).filter((c) => c.name === "w:p");
      const infos = ps.map((p) => paraInfo(p.xml, styleNames));
      const shaded = /<w:shd [^>]*w:fill="(?!auto|FFFFFF|ffffff)[0-9A-Fa-f]{6}"/.test(tc.xml);
      return { text: infos.map((i) => i.text).join("\n"), bold: infos.some((i) => i.bold), shaded,
               align: infos[0]?.align };
    })
  );
  const hs = (c) => c.bold || c.shaded;
  const filled = (row) => row.filter((c) => c.text.trim());
  const nCols = Math.max(0, ...rows.map((r) => r.length));
  // label-isi: kolom pertama tebal/berwarna di (hampir) setiap baris, kolom lain biasa
  const labelValue = nCols >= 2 && rows.length >= 2 &&
    rows.filter((r) => r[0] && r[0].text.trim() && hs(r[0])).length >= Math.ceil(rows.length * 0.75) &&
    rows.filter((r) => r.slice(1).some((c) => c.text.trim() && !hs(c))).length >= Math.ceil(rows.length * 0.5);
  let headerRows = 0;
  if (!labelValue) {
    while (headerRows < rows.length - 1 && rows[headerRows].length === nCols && filled(rows[headerRows]).length && filled(rows[headerRows]).every(hs)) headerRows++;
    if (headerRows === rows.length - 1 && rows.length > 2) headerRows = 1;
  }
  const all = rows.flat().map((c) => c.text).join(" ");
  const signature = rows.length <= 6 && /(dibuat|disetujui|mengetahui|menyetujui|diperiksa|tanda tangan|ttd|hormat kami|prepared|approved|acknowledged)/i.test(all);
  return { rows, labelValue, headerRows, signature };
}

function readStyleNames(files) {
  const map = {};
  const xml = files.get("word/styles.xml")?.toString("utf8") || "";
  for (const m of xml.matchAll(/<w:style\b[^>]*w:styleId="([^"]+)"[^>]*>[\s\S]*?<w:name w:val="([^"]+)"/g)) map[m[1]] = m[2];
  return map;
}

/** Parse a .docx buffer into an analysed template. */
export function analyzeTemplate(buffer) {
  const files = readZip(buffer);
  const docXml = files.get("word/document.xml")?.toString("utf8");
  if (!docXml) throw new Error("Template .docx tidak memiliki word/document.xml.");
  const bodyOpen = docXml.search(/<w:body\s*>/);
  const bodyInnerStart = docXml.indexOf(">", bodyOpen) + 1;
  const bodyClose = docXml.lastIndexOf("</w:body>");
  const styleNames = readStyleNames(files);
  const kids = children(docXml, bodyInnerStart, bodyClose);
  const sectPr = kids.filter((k) => k.name === "w:sectPr").pop();
  const blocks = [];
  for (const k of kids) {
    if (k.name === "w:p") blocks.push({ id: blocks.length, kind: "p", xml: k.xml, info: paraInfo(k.xml, styleNames) });
    else if (k.name === "w:tbl") blocks.push({ id: blocks.length, kind: "table", xml: k.xml, info: tableInfo(k.xml, styleNames) });
    else if (k.name === "w:sdt") blocks.push({ id: blocks.length, kind: "other", xml: k.xml, info: { text: paraText(k.xml) } });
  }
  const headerText = [...files.keys()].filter((k) => /^word\/header\d*\.xml$/.test(k))
    .map((k) => paraText(files.get(k).toString("utf8").replace(/<\/w:p>/g, "\n</w:p>").replace(/<w:p\b/g, "<w:t>\n</w:t><w:p")))
    .join("\n").split("\n").map((x) => x.trim()).filter(Boolean);
  return {
    files, blocks, headerText: [...new Set(headerText)].slice(0, 8),
    prefix: docXml.slice(0, bodyInnerStart),
    suffix: (sectPr ? sectPr.xml : "") + docXml.slice(bodyClose),
  };
}

/** Human/AI readable description of the template blocks. */
export function describeTemplate(tpl) {
  const lines = [];
  if (tpl.headerText?.length) lines.push(`(Kop/header halaman, tidak diubah: ${tpl.headerText.join(" · ")})`);
  const cut = (s, n = 220) => { const t = s.replace(/\n/g, "⏎").replace(/\t/g, "⇥"); return t.length > n ? t.slice(0, n) + "…" : t; };
  for (const b of tpl.blocks) {
    if (b.kind === "p") {
      const i = b.info;
      const tags = [i.style && `style=${i.style}`, i.align && `align=${i.align}`, i.bold && "bold", i.italic && "italic",
        i.size && `${i.size}pt`, i.list && "list-item", i.marked && "LABEL-TEBAL+ISI", i.image && "HAS-IMAGE",
        !i.text.trim() && !i.image && "spasi-kosong"].filter(Boolean).join(" ");
      lines.push(`[${b.id}] P ${tags} | "${cut(i.marked || i.text)}"`);
    } else if (b.kind === "table") {
      const { rows: r, labelValue, headerRows, signature } = b.info;
      const cols = Math.max(0, ...r.map((x) => x.length));
      const kind = signature ? "TANDA-TANGAN" : labelValue ? "LABEL-ISI (kolom 1 = label tetap, tanpa header)" : `DATA (headerRows=${headerRows})`;
      lines.push(`[${b.id}] TABLE ${kind} | ${r.length} rows x ${cols} cols`);
      const show = r.length > 14 ? [...r.slice(0, 12), null, r[r.length - 1]] : r;
      show.forEach((row, k) => {
        if (!row) return lines.push(`     … ${r.length - 13} baris lain dengan format sama`);
        const ri = r.indexOf(row);
        const tag = !labelValue && ri < headerRows ? " (header)" : row.length < cols ? ` (baris grup, ${row.length} sel)` : "";
        lines.push(`     row${ri}${tag}: ` + row.map((c) => `"${cut(c.text, 80)}"`).join(" | "));
      });
    } else {
      lines.push(`[${b.id}] OTHER (content control) | "${cut(b.info.text)}"`);
    }
  }
  return lines.join("\n");
}

// ---------- rendering ----------
function stripIds(open) {
  return open.replace(/\s+w14:(paraId|textId)="[^"]*"/g, "");
}

function setBold(rPr, on) {
  let r = rPr || "<w:rPr></w:rPr>";
  r = r.replace(/<w:b(?:\s[^>]*)?\/>/g, "").replace(/<w:bCs(?:\s[^>]*)?\/>/g, "");
  if (!on) return r === "<w:rPr></w:rPr>" ? "" : r;
  // keep schema order: rStyle, rFonts, b, bCs, ...
  const m = r.match(/^<w:rPr>((?:<w:rStyle[^>]*\/>)?(?:<w:rFonts[^>]*\/>)?)/);
  const head = m ? m[0] : "<w:rPr>";
  return head + "<w:b/><w:bCs/>" + r.slice(head.length);
}

function buildRuns(text, baseRPr, fmt = {}) {
  text = clean(text);
  const hasMarkup = /\*\*[^*]+\*\*/.test(text);
  const parts = hasMarkup ? text.split("**") : [text];
  let out = "";
  parts.forEach((seg, idx) => {
    if (!seg) return;
    const bold = idx % 2 === 1;
    const rPr = !hasMarkup ? baseRPr || ""
      : bold ? fmt.boldRPr ?? setBold(baseRPr, true) : fmt.plainRPr ?? setBold(baseRPr, false);
    const tokens = seg.split(/(\t|\n)/);
    let content = "";
    for (const t of tokens) {
      if (t === "\t") content += "<w:tab/>";
      else if (t === "\n") content += "<w:br/>";
      else if (t) content += `<w:t xml:space="preserve">${esc(t)}</w:t>`;
    }
    out += `<w:r>${rPr}${content}</w:r>`;
  });
  return out;
}

export function renderParagraph(pXml, text) {
  const { open, body } = inner({ xml: pXml });
  const pPr = (body.match(/^\s*(<w:pPr>[\s\S]*?<\/w:pPr>)/) || [])[1] || "";
  const firstTextRun = runs(body).find((r) => /<w:t[\s>]/.test(r));
  let base = firstTextRun ? getRPr(firstTextRun) : "";
  if (!firstTextRun) {
    const markRPr = pPr.match(/<w:rPr>[\s\S]*?<\/w:rPr>/);
    if (markRPr) base = markRPr[0].replace(/<w:(ins|del|moveFrom|moveTo)\b[^>]*\/>/g, "");
  }
  // paragraf campuran (label tebal + isi biasa): pakai format run aslinya masing-masing
  const textRuns = runs(body).filter((r) => /<w:t[\s>]/.test(r) && paraText(r).trim());
  const boldRun = textRuns.find((r) => isBoldRPr(getRPr(r)));
  const plainRun = textRuns.find((r) => !isBoldRPr(getRPr(r)));
  const fmt = boldRun && plainRun ? { boldRPr: getRPr(boldRun), plainRPr: getRPr(plainRun) } : {};
  let t = String(text ?? "");
  if (fmt.boldRPr && !t.includes("**")) {
    // AI lupa menandai label: tebalkan sampai pemisah yang sama dengan template (mis. ":")
    const boldText = textRuns.filter((r) => isBoldRPr(getRPr(r))).map(paraText).join("").trim();
    const first = textRuns[0] && isBoldRPr(getRPr(textRuns[0]));
    const sep = boldText.slice(-1);
    const k = first && /[:.\-–)]/.test(sep) ? t.indexOf(sep) : -1;
    if (k > 0 && k < 60) t = `**${t.slice(0, k + 1)}**${t.slice(k + 1)}`;
    else base = fmt.plainRPr;
  }
  return `${stripIds(open)}${pPr}${buildRuns(t, base, fmt)}</w:p>`;
}

function renderCell(tcXml, text, width) {
  const { open, body } = inner({ xml: tcXml });
  const kids = children(body);
  let tcPr = kids.find((k) => k.name === "w:tcPr")?.xml || "";
  if (width) {
    tcPr = tcPr.replace(/<w:gridSpan[^>]*\/>/, "");
    tcPr = /<w:tcW\b/.test(tcPr) ? tcPr.replace(/<w:tcW\b[^>]*\/>/, `<w:tcW w:w="${width}" w:type="dxa"/>`)
      : tcPr ? tcPr.replace("<w:tcPr>", `<w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>`) : `<w:tcPr><w:tcW w:w="${width}" w:type="dxa"/></w:tcPr>`;
  }
  const protoP = kids.find((k) => k.name === "w:p")?.xml || "<w:p></w:p>";
  const lines = String(text ?? "").split("\n");
  return `${open}${tcPr}${lines.map((l) => renderParagraph(protoP, l)).join("")}</w:tc>`;
}

const cellsOf = (trXml) => children(inner({ xml: trXml }).body).filter((k) => k.name === "w:tc");

function renderRow(trXml, cells, widths) {
  const { open, body } = inner({ xml: trXml });
  const kids = children(body);
  const pre = kids.filter((k) => k.name === "w:trPr" || k.name === "w:tblPrEx").map((k) => k.xml).join("");
  const protoCells = kids.filter((k) => k.name === "w:tc");
  if (!protoCells.length) return trXml;
  const fit = widths && cells.length !== protoCells.length;
  const n = fit ? cells.length : Math.max(protoCells.length, cells.length);
  let out = "";
  for (let j = 0; j < n; j++) out += renderCell(protoCells[Math.min(j, protoCells.length - 1)].xml, cells[j] ?? "", fit ? widths[j] : undefined);
  return `${stripIds(open)}${pre}${out}</w:tr>`;
}

/** Lebar kolom baru bila jumlah kolom berbeda dari template. */
function fitWidths(gridXml, n) {
  const cols = [...(gridXml || "").matchAll(/<w:gridCol w:w="(\d+)"/g)].map((m) => +m[1]);
  const total = cols.reduce((a, b) => a + b, 0) || 9300;
  if (cols.length === n) return cols;
  const narrow = cols.length > 1 && cols[0] < total * 0.12 && n > 2 ? cols[0] : 0;
  const rest = Math.floor((total - narrow) / (n - (narrow ? 1 : 0)));
  return Array.from({ length: n }, (_, i) => (i === 0 && narrow ? narrow : rest));
}

export function renderTable(tblXml, rows, headerRows, info = {}) {
  const { open, body } = inner({ xml: tblXml });
  const kids = children(body);
  const protoRows = kids.filter((k) => k.name === "w:tr");
  if (!protoRows.length) return tblXml;
  const protoN = protoRows.map((r) => cellsOf(r.xml).length);
  const maxN = Math.max(...protoN);
  const want = Math.max(1, ...rows.map((r) => (r || []).length));
  // jumlah kolom beda dari template: sesuaikan grid & lebar sel
  let widths, grid = kids.find((k) => k.name === "w:tblGrid")?.xml;
  if (want !== maxN && want > 1) {
    widths = fitWidths(grid, want);
    grid = `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>`;
  }
  const pre = kids.filter((k) => k.name !== "w:tr").map((k) => (k.name === "w:tblGrid" ? grid : k.xml)).join("");
  const h = Math.max(0, Math.min(headerRows ?? info.headerRows ?? 1, protoRows.length - 1));
  const bodyProtos = protoRows.slice(h);
  const bodyProto = bodyProtos.find((r, i) => protoN[h + i] === maxN) || protoRows[h];
  const out = rows.map((cells, i) => {
    cells = (cells || []).map((c) => String(c ?? ""));
    let proto;
    if (i < h) proto = protoRows[i];
    else if (cells.length < maxN && cells.length < want) // baris grup / sel gabungan
      proto = bodyProtos.find((r, k) => protoN[h + k] === cells.length) || bodyProto;
    else if (info.labelValue || info.signature) proto = protoRows[Math.min(i, protoRows.length - 1)]; // label-isi / tanda tangan: baris per baris
    else proto = bodyProto;
    const ownN = cellsOf(proto.xml).length;
    return renderRow(proto.xml, cells, ownN !== cells.length ? (widths || (cells.length !== ownN && fitWidths(grid, cells.length))) : widths);
  }).join("");
  return `${open}${pre}${out}</w:tbl>`;
}

/**
 * plan.blocks: [{like: id, text?: string, rows?: string[][], headerRows?: number, keep?: boolean}]
 */
export function renderDocument(tpl, plan) {
  const byId = new Map(tpl.blocks.map((b) => [b.id, b]));
  const firstP = tpl.blocks.find((b) => b.kind === "p");
  const preview = [];
  let bodyXml = "";
  let lastWasTable = false;
  for (const blk of withFixedBlocks(tpl, plan.blocks || [])) {
    let src = byId.get(Number(blk.like));
    if (!src) src = blk.rows ? tpl.blocks.find((b) => b.kind === "table") || firstP : firstP;
    if (!src) continue;
    if (blk.keep || src.kind === "other" || (src.kind === "p" && src.info.image && blk.text == null)) {
      if (lastWasTable && src.kind === "table") bodyXml += "<w:p/>";
      bodyXml += src.xml;
      preview.push(src.kind === "table" ? { type: "table", rows: src.info.rows.map((r) => r.map((c) => c.text)), header: 1 }
        : { type: "p", text: src.info.text, ...pick(src.info), image: src.info.image });
      lastWasTable = src.kind === "table";
      continue;
    }
    if (src.kind === "table") {
      const rows = Array.isArray(blk.rows) ? blk.rows : [[blk.text ?? ""]];
      const headerRows = src.info.labelValue ? 0 : blk.headerRows ?? src.info.headerRows ?? 1;
      if (lastWasTable) bodyXml += "<w:p/>"; // Word merges adjacent tables otherwise
      bodyXml += renderTable(src.xml, rows, headerRows, src.info);
      preview.push({ type: "table", rows, header: headerRows });
      lastWasTable = true;
    } else {
      const text = blk.text ?? (Array.isArray(blk.rows) ? blk.rows.map((r) => r.join("\t")).join("\n") : "");
      bodyXml += renderParagraph(src.xml, text);
      preview.push({ type: "p", text, ...pick(src.info) });
      lastWasTable = false;
    }
  }
  const files = new Map(tpl.files);
  files.set("word/document.xml", Buffer.from(tpl.prefix + bodyXml + tpl.suffix, "utf8"));
  // drop leftovers that may reference removed content
  return { docx: writeZip(files), preview };
}

/**
 * Jaga bagian tetap template yang dilewati AI: logo/gambar di atas tetap di atas,
 * tabel tanda tangan tetap di akhir.
 */
function withFixedBlocks(tpl, blocks) {
  if (tpl.palette) return blocks; // palet PDF: blok contoh bukan bagian template pengguna
  const used = new Set(blocks.map((b) => Number(b.like)));
  const firstUsed = Math.min(...blocks.map((b) => Number(b.like)).filter((n) => !isNaN(n)));
  const head = tpl.blocks.filter((b) => b.kind === "p" && b.info.image && !used.has(b.id) && b.id < firstUsed).map((b) => ({ like: b.id, keep: true }));
  const sig = tpl.blocks.filter((b) => b.kind === "table" && b.info.signature && !used.has(b.id)).map((b) => ({ like: b.id, keep: true }));
  return [...head, ...blocks, ...sig];
}

const pick = (i) => ({ align: i.align, bold: i.bold, size: i.size, list: i.list, style: i.style });

/** Plain-text version of the result (for copy). */
export function previewToText(preview) {
  return preview.map((b) => b.type === "table"
    ? b.rows.map((r) => r.join(" | ")).join("\n")
    : (b.list ? "• " : "") + String(b.text || "").replace(/\*\*/g, "")).join("\n");
}

/** Extract plain text from any .docx (used for raw MoM input). */
export function docxToText(buffer) {
  const tpl = analyzeTemplate(buffer);
  return tpl.blocks.map((b) => b.kind === "table"
    ? b.info.rows.map((r) => r.map((c) => c.text.replace(/\n/g, " / ")).join(" | ")).join("\n")
    : (b.info.list ? "- " : "") + b.info.text).join("\n");
}
