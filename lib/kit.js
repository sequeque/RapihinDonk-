// "Kit format": blok tambahan yang dibuat dengan gaya template pengguna (font, ukuran, warna)
// untuk struktur yang belum ada contohnya di template: topik bernomor (1.), subtopik (a.),
// butir (•), sub-butir (o), paragraf uraian, dan tabel tindak lanjut.
// Penomoran memakai numbering asli Word sehingga rapi dan sejajar.
import { paraInfo, readStyleNames } from "./docx.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** rPr teks isi dari template: paragraf isi pertama yang bukan judul. */
function baseRunPr(tpl) {
  const styleNames = readStyleNames(tpl.files);
  for (const b of tpl.blocks) {
    if (b.kind !== "p" || b.info.image || !b.info.text.trim()) continue;
    const st = (b.info.style || "").toLowerCase();
    if (/title|heading|judul/.test(st) && !/\t/.test(b.info.text)) continue;
    const run = [...b.xml.matchAll(/<w:r(?:\s[^>]*)?>([\s\S]*?)<\/w:r>/g)].map((m) => m[1]).find((r) => /<w:t[\s>]/.test(r));
    const rPr = run?.match(/<w:rPr>([\s\S]*?)<\/w:rPr>/)?.[1];
    if (rPr != null) return clean(rPr);
  }
  void styleNames;
  return "";
}

// buang format yang tidak boleh ikut ke teks isi
const clean = (rPr) => rPr
  .replace(/<w:(b|bCs|i|iCs|u|caps|smallCaps|strike|highlight|vertAlign|rStyle)\b[^>]*\/>/g, "")
  .replace(/<w:lang\b[^>]*\/>/g, "");

const withBold = (rPr) => {
  const m = rPr.match(/^((?:<w:rFonts[^>]*\/>)?)/);
  return m[1] + "<w:b/><w:bCs/>" + rPr.slice(m[1].length);
};

function pageWidth(tpl) {
  const s = tpl.suffix || "";
  const w = +(s.match(/<w:pgSz[^>]*w:w="(\d+)"/)?.[1] || 11906);
  const l = +(s.match(/<w:pgMar[^>]*w:left="(\d+)"/)?.[1] || 1440);
  const r = +(s.match(/<w:pgMar[^>]*w:right="(\d+)"/)?.[1] || 1440);
  return Math.max(5000, w - l - r);
}

function addNumbering(files, rPr) {
  let xml = files.get("word/numbering.xml")?.toString("utf8");
  const fresh = !xml;
  if (fresh) xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"></w:numbering>`;
  const absIds = [...xml.matchAll(/<w:abstractNum\b[^>]*w:abstractNumId="(\d+)"/g)].map((m) => +m[1]);
  const numIds = [...xml.matchAll(/<w:num\b[^>]*w:numId="(\d+)"/g)].map((m) => +m[1]);
  const absId = Math.max(0, ...absIds) + 1;
  const numId = Math.max(0, ...numIds) + 1;
  const fonts = rPr.match(/<w:rFonts[^>]*\/>/)?.[0] || "";
  const sz = (rPr.match(/<w:sz [^>]*\/>/)?.[0] || "") + (rPr.match(/<w:szCs [^>]*\/>/)?.[0] || "");
  const color = rPr.match(/<w:color [^>]*\/>/)?.[0] || "";
  const lvl = (i, fmt, text, left, bold, font) =>
    `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/>` +
    `<w:pPr><w:ind w:left="${left}" w:hanging="360"/></w:pPr>` +
    `<w:rPr>${font || fonts}${bold ? "<w:b/><w:bCs/>" : ""}${color}${sz}</w:rPr></w:lvl>`;
  const abs = `<w:abstractNum w:abstractNumId="${absId}"><w:multiLevelType w:val="multilevel"/>` +
    lvl(0, "decimal", "%1.", 360, true) + lvl(1, "lowerLetter", "%2.", 720, true) +
    lvl(2, "bullet", "•", 1080, false) +
    lvl(3, "bullet", "o", 1440, false, `<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Courier New" w:hint="default"/>`) +
    lvl(4, "bullet", "▪", 1800, false) + `</w:abstractNum>`;
  const firstNum = xml.search(/<w:num\b/);
  xml = firstNum >= 0 ? xml.slice(0, firstNum) + abs + xml.slice(firstNum) : xml.replace("</w:numbering>", abs + "</w:numbering>");
  xml = xml.replace("</w:numbering>", `<w:num w:numId="${numId}"><w:abstractNumId w:val="${absId}"/></w:num></w:numbering>`);
  files.set("word/numbering.xml", Buffer.from(xml, "utf8"));
  if (fresh) {
    const ct = files.get("[Content_Types].xml").toString("utf8");
    if (!/numbering\.xml/.test(ct)) files.set("[Content_Types].xml", Buffer.from(ct.replace("</Types>",
      `<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>`), "utf8"));
    const relsKey = "word/_rels/document.xml.rels";
    const rels = files.get(relsKey)?.toString("utf8");
    if (rels && !/numbering\.xml/.test(rels)) files.set(relsKey, Buffer.from(rels.replace("</Relationships>",
      `<Relationship Id="rIdKitNum" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>`), "utf8"));
  }
  return numId;
}

// spacing ditaruh setelah elemen yang menurut skema mendahuluinya (pStyle, keepNext, numPr, pBdr, tabs, ...)
function insertSpacing(pPrInner) {
  const sp = `<w:spacing w:before="0" w:after="120"/>`;
  const m = pPrInner.match(/<w:(ind|contextualSpacing|jc|textDirection|outlineLvl)\b/);
  return m ? pPrInner.slice(0, m.index) + sp + pPrInner.slice(m.index) : pPrInner + sp;
}

const para = (pPr, rPr, text) => `<w:p><w:pPr>${pPr}</w:pPr><w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ""}<w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`;

function kitTable(rPr, width) {
  const w = [Math.round(width * 0.08), Math.round(width * 0.72)];
  w.push(width - w[0] - w[1]);
  const bd = `w:val="single" w:sz="4" w:space="0" w:color="808080"`;
  const cell = (t, i, head) => `<w:tc><w:tcPr><w:tcW w:w="${w[i]}" w:type="dxa"/>${head ? `<w:shd w:val="clear" w:color="auto" w:fill="D9E2F3"/>` : ""}<w:vAlign w:val="center"/></w:tcPr>` +
    para(`<w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>${head || i === 0 ? `<w:jc w:val="center"/>` : ""}`, head ? withBold(rPr) : rPr, t) + `</w:tc>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="${width}" w:type="dxa"/><w:tblBorders><w:top ${bd}/><w:left ${bd}/><w:bottom ${bd}/><w:right ${bd}/><w:insideH ${bd}/><w:insideV ${bd}/></w:tblBorders>` +
    `<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
    `<w:tblGrid>${w.map((x) => `<w:gridCol w:w="${x}"/>`).join("")}</w:tblGrid>` +
    `<w:tr><w:trPr><w:tblHeader/></w:trPr>${["No.", "Tindak Lanjut", "PIC"].map((t, i) => cell(t, i, true)).join("")}</w:tr>` +
    `<w:tr>${["1", "Uraian tindak lanjut", "Nama"].map((t, i) => cell(t, i, false)).join("")}</w:tr></w:tbl>`;
}

/**
 * Tambahkan kit ke template (mutasi): blok baru diberi id lanjutan dan kit=true.
 * Dipakai hanya untuk template Word milik pengguna.
 */
export function addKit(tpl, tableInfo) {
  const rPr = baseRunPr(tpl);
  const numId = addNumbering(tpl.files, rPr);
  const num = (lvl) => `<w:numPr><w:ilvl w:val="${lvl}"/><w:numId w:val="${numId}"/></w:numPr>`;
  const sp = (b, a) => `<w:spacing w:before="${b}" w:after="${a}" w:line="264" w:lineRule="auto"/>`;
  const items = [
    ["Topik bernomor (1., 2., 3.)", `<w:keepNext/>${num(0)}${sp(200, 60)}`, withBold(rPr)],
    ["Subtopik berhuruf (a., b., c.)", `<w:keepNext/>${num(1)}${sp(100, 40)}`, withBold(rPr)],
    ["Butir isi (•)", `${num(2)}${sp(0, 40)}<w:jc w:val="both"/>`, rPr],
    ["Sub-butir (o)", `${num(3)}${sp(0, 40)}<w:jc w:val="both"/>`, rPr],
    ["Paragraf uraian di bawah subtopik", `${sp(0, 60)}<w:ind w:left="720"/><w:jc w:val="both"/>`, rPr],
  ];
  const styleNames = readStyleNames(tpl.files);
  for (const [text, pPr, r] of items) {
    const xml = para(pPr, r, text);
    tpl.blocks.push({ id: tpl.blocks.length, kind: "p", xml, info: { ...paraInfo(xml, styleNames), kitLabel: text }, kit: true });
  }
  // subjudul/tanggal di bawah judul: gaya paragraf judul template, ukuran lebih kecil
  const title = tpl.blocks.find((b) => !b.kit && b.kind === "p" && !b.info.image && b.info.text.trim() && /title|judul/i.test(b.info.style || ""))
    || tpl.blocks.find((b) => !b.kit && b.kind === "p" && !b.info.image && b.info.text.trim() && b.info.bold && (b.info.size || 0) >= 14);
  if (title) {
    const pPr = (title.xml.match(/<w:pPr>[\s\S]*?<\/w:pPr>/) || ["<w:pPr></w:pPr>"])[0]
      .replace(/<w:spacing\b[^>]*\/>/, "").replace("<w:pPr>", "<w:pPr>").replace(/(<w:pStyle[^>]*\/>)/, "$1");
    const run = [...title.xml.matchAll(/<w:r(?:\s[^>]*)?>([\s\S]*?)<\/w:r>/g)].map((m) => m[1]).find((r) => /<w:t[\s>]/.test(r)) || "";
    let tr = (run.match(/<w:rPr>([\s\S]*?)<\/w:rPr>/) || [, ""])[1].replace(/<w:szCs?\b[^>]*\/>/g, "");
    tr = tr + `<w:sz w:val="26"/><w:szCs w:val="26"/>`;
    const inner = pPr.slice(7, -8).replace(/(<w:rPr>[\s\S]*<\/w:rPr>)/, "");
    const spaced = inner.replace(/(<w:pStyle[^>]*\/>)?/, (m) => `${m}`) + "";
    const xml = para(insertSpacing(spaced), tr, "Selasa, 1 Januari 2026");
    tpl.blocks.push({ id: tpl.blocks.length, kind: "p", xml, info: { ...paraInfo(xml, styleNames), kitLabel: "Subjudul / tanggal di bawah judul (gaya judul, lebih kecil)" }, kit: true });
  }
  const tbl = kitTable(rPr, pageWidth(tpl));
  tpl.blocks.push({ id: tpl.blocks.length, kind: "table", xml: tbl, info: tableInfo(tbl, styleNames), kit: true });
  tpl.kit = true;
  return tpl;
}
