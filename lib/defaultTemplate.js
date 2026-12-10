// Template bawaan (built-in), dipakai saat pengguna belum punya template sendiri,
// atau saat template pengguna berupa PDF/teks (AI mengikuti strukturnya, format dari sini).
import { writeZip } from "./zip.js";

const FONT = "Calibri";
const xesc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Satu paragraf Word.
 * opsi: align, bold, italic, underline, size, color, font, spacing (jarak huruf, twips),
 *       before, after, tabs, ind {left,right,hanging}, num, border ('bottom-double' | 'bottom-gold')
 */
const p = (text, o = {}) => {
  const { align, bold, italic, underline, size, color, font, spacing, before = 0, after = 80, tabs, ind, num, border } = o;
  const bdr = border === "bottom-double" ? `<w:pBdr><w:bottom w:val="double" w:sz="6" w:space="4" w:color="333333"/></w:pBdr>`
    : border === "bottom-gold" ? `<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="6" w:color="C8A15A"/></w:pBdr>` : "";
  const pPr = [
    num && `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${num}"/></w:numPr>`,
    bdr,
    tabs && `<w:tabs>${tabs.map((t) => `<w:tab w:val="left" w:pos="${t}"/>`).join("")}</w:tabs>`,
    `<w:spacing w:before="${before}" w:after="${after}" w:line="276" w:lineRule="auto"/>`,
    ind && `<w:ind w:left="${ind.left || 0}"${ind.right ? ` w:right="${ind.right}"` : ""}${ind.hanging ? ` w:hanging="${ind.hanging}"` : ""}/>`,
    align && `<w:jc w:val="${align}"/>`,
  ].filter(Boolean).join("");
  const rPr = [
    font && `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>`,
    bold && "<w:b/><w:bCs/>",
    italic && "<w:i/><w:iCs/>",
    color && `<w:color w:val="${color}"/>`,
    spacing && `<w:spacing w:val="${spacing}"/>`,
    size && `<w:sz w:val="${size * 2}"/><w:szCs w:val="${size * 2}"/>`,
    underline && `<w:u w:val="single"/>`,
  ].filter(Boolean).join("");
  const runText = (seg) => xesc(seg).split("\t").map((t, i) => (i ? "<w:tab/>" : "") + (t ? `<w:t xml:space="preserve">${t}</w:t>` : "")).join("");
  // "**tebal** biasa" → run tebal + run biasa
  const segs = text.includes("**") ? text.split("**") : [text];
  const out = segs.map((seg, i) => {
    if (!seg) return "";
    const r = segs.length > 1 && i % 2 === 1 && !bold ? `<w:b/><w:bCs/>${rPr}` : rPr;
    return `<w:r>${r ? `<w:rPr>${r}</w:rPr>` : ""}${runText(seg)}</w:r>`;
  }).join("");
  return `<w:p><w:pPr>${pPr}</w:pPr>${out}</w:p>`;
};

const cell = (text, w, { bold, shade, align, span } = {}) =>
  `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${span ? `<w:gridSpan w:val="${span}"/>` : ""}${shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${shade}"/>` : ""}<w:vAlign w:val="center"/></w:tcPr>` +
  p(text, { bold, align, after: 0 }) + `</w:tc>`;

const BORDER = `w:val="single" w:sz="4" w:space="0" w:color="808080"`;
const tblPr = (w, borders = true) => `<w:tblPr><w:tblW w:w="${w}" w:type="dxa"/>` +
  (borders ? `<w:tblBorders><w:top ${BORDER}/><w:left ${BORDER}/><w:bottom ${BORDER}/><w:right ${BORDER}/><w:insideH ${BORDER}/><w:insideV ${BORDER}/></w:tblBorders>`
    : `<w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map((b) => `<w:${b} w:val="nil"/>`).join("")}</w:tblBorders>`) +
  `<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr>`;
const grid = (widths) => `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>`;

/** Tabel peserta: baris grup (Internal – nama kantor / Eksternal – nama instansi) lalu nama-nama. */
function pesertaTable() {
  const w = [600, 4200, 4500];
  return `<w:tbl>${tblPr(9300)}${grid(w)}` +
    `<w:tr><w:trPr><w:tblHeader/></w:trPr>${["No", "Nama", "Jabatan / Peran"].map((t, i) => cell(t, w[i], { bold: true, shade: "D9E2F3", align: "center" })).join("")}</w:tr>` +
    `<w:tr>${cell("Internal – Nama Kantor", 9300, { bold: true, shade: "F2F2F2", span: 3 })}</w:tr>` +
    `<w:tr>${["1", "Nama peserta", "Jabatan"].map((t, i) => cell(t, w[i], { align: i === 0 ? "center" : undefined })).join("")}</w:tr>` +
    `</w:tbl>`;
}

/** Tabel identitas label-isi (kolom label tebal berwarna). */
function labelTable() {
  const w = [2600, 6700];
  const row = (l, v) => `<w:tr>${cell(l, w[0], { bold: true, shade: "F2F2F2" })}${cell(v, w[1])}</w:tr>`;
  return `<w:tbl>${tblPr(9300)}${grid(w)}${row("Hari, Tanggal", "Senin, 1 Januari 2026")}${row("Tempat", "Ruang rapat")}</w:tbl>`;
}

/** Tabel tanda tangan dua kolom tanpa garis. */
function signTable() {
  const w = [4650, 4650];
  const c = (t, o = {}) => cell(t, 4650, { align: "center", ...o });
  return `<w:tbl>${tblPr(9300, false)}${grid(w)}` +
    `<w:tr>${c("Dibuat oleh,")}${c("Mengetahui,")}</w:tr>` +
    `<w:tr><w:trPr><w:trHeight w:val="1100"/></w:trPr>${c("")}${c("")}</w:tr>` +
    `<w:tr>${c("Nama Penanda Tangan", { bold: true })}${c("Nama Penanda Tangan", { bold: true })}</w:tr></w:tbl>`;
}

function actionTable() {
  const widths = [600, 3400, 2700, 1300, 1300];
  const border = `w:val="single" w:sz="4" w:space="0" w:color="808080"`;
  return `<w:tbl><w:tblPr><w:tblW w:w="9300" w:type="dxa"/><w:tblBorders><w:top ${border}/><w:left ${border}/><w:bottom ${border}/><w:right ${border}/><w:insideH ${border}/><w:insideV ${border}/></w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
    `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>` +
    `<w:tr><w:trPr><w:tblHeader/></w:trPr>${["No", "Pembahasan", "Keputusan / Tindak Lanjut", "PIC", "Tenggat"].map((t, i) => cell(t, widths[i], { bold: true, shade: "D9E2F3", align: "center" })).join("")}</w:tr>` +
    `<w:tr>${["1", "Uraian pembahasan", "Keputusan", "Nama", "Tanggal"].map((t, i) => cell(t, widths[i], { align: i === 0 ? "center" : undefined })).join("")}</w:tr>` +
    `</w:tbl>`;
}

const A4 = `<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1304" w:bottom="1418" w:left="1304" w:header="709" w:footer="709" w:gutter="0"/>`;
const A4_LANDSCAPE = `<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="1134" w:right="1418" w:bottom="1134" w:left="1418" w:header="567" w:footer="567" w:gutter="0"/>` +
  `<w:pgBorders w:offsetFrom="page">${["top", "left", "bottom", "right"].map((s) => `<w:${s} w:val="double" w:sz="12" w:space="24" w:color="C8A15A"/>`).join("")}</w:pgBorders>`;

function packageDocx(body, sectPr) {
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${body}<w:sectPr>${sectPr}</w:sectPr></w:body></w:document>`;
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:eastAsia="${FONT}" w:cs="${FONT}"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="id-ID"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>`;
  const numberingXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
  return writeZip(new Map([
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`],
    ["word/_rels/document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>`],
    ["word/document.xml", documentXml],
    ["word/styles.xml", stylesXml],
    ["word/numbering.xml", numberingXml],
  ]));
}

/** Notulen rapat standar. */
export function defaultTemplateDocx() {
  const body = [
    p("NAMA ORGANISASI / UNIT", { align: "center", bold: true, size: 13, after: 0 }),
    p("Alamat organisasi", { align: "center", size: 9, after: 200, border: "bottom-double" }),
    p("NOTULEN RAPAT", { align: "center", bold: true, size: 15, before: 120, after: 40 }),
    p("Judul rapat", { align: "center", size: 11, after: 240 }),
    p("Hari, Tanggal\t: Senin, 1 Januari 2026", { tabs: [2268], ind: { left: 2410, hanging: 2410 }, after: 40 }),
    p("", { after: 0 }),
    p("A. Peserta Rapat", { bold: true, size: 12, before: 200, after: 80 }),
    pesertaTable(),
    p("Paragraf isi notulen ditulis dengan bahasa baku dan ringkas.", { align: "both" }),
    p("Poin daftar berbutir", { num: 1, ind: { left: 720, hanging: 360 }, after: 40 }),
    p("1.\tPoin daftar bernomor", { ind: { left: 720, hanging: 360 }, tabs: [720], after: 40 }),
    actionTable(),
    p("Kota, 1 Januari 2026", { align: "right", before: 360, after: 0 }),
    p("Notulis,", { align: "right", after: 720 }),
    p("Nama Notulis", { align: "right", bold: true, underline: true, after: 0 }),
  ].join("");
  return packageDocx(body, A4);
}

/**
 * Palet format untuk template PDF/teks: AI meniru susunan template pengguna
 * dengan memilih blok yang paling mirip dari sini.
 */
export function paletteDocx() {
  const body = [
    p("NAMA ORGANISASI (kop, tengah, tebal)", { align: "center", bold: true, size: 14, after: 0 }),
    p("Alamat · telepon (kop, tengah, kecil, garis bawah)", { align: "center", size: 9, after: 200, border: "bottom-double" }),
    p("JUDUL DOKUMEN (tengah, tebal)", { align: "center", bold: true, size: 15, before: 120, after: 40 }),
    p("Subjudul / nomor (tengah)", { align: "center", size: 11, after: 200 }),
    p("JUDUL RATA KIRI (tebal)", { bold: true, size: 14, after: 120 }),
    p("Label\t: isi baris label", { tabs: [2268], ind: { left: 2410, hanging: 2410 }, after: 40 }),
    labelTable(),
    p("", { after: 0 }),
    p("A. Judul Bagian (tebal)", { bold: true, size: 12, before: 200, after: 80 }),
    p("Subjudul topik (tebal, lebih kecil)", { bold: true, before: 120, after: 40 }),
    p("Paragraf isi rata kanan-kiri.", { align: "both" }),
    p("Paragraf isi rata kiri.", {}),
    p("**Label tebal:** isi biasa dalam satu paragraf", { align: "both" }),
    p("Poin daftar berbutir", { num: 1, ind: { left: 720, hanging: 360 }, after: 40 }),
    p("1.\tPoin daftar bernomor", { ind: { left: 720, hanging: 360 }, tabs: [720], after: 40 }),
    pesertaTable(),
    actionTable(),
    p("Kota, 1 Januari 2026 (rata kanan)", { align: "right", before: 360, after: 0 }),
    p("Jabatan, (rata kanan)", { align: "right", after: 720 }),
    p("Nama Penanda Tangan (rata kanan, tebal, garis bawah)", { align: "right", bold: true, underline: true, after: 0 }),
    p("", { after: 0 }),
    signTable(),
  ].join("");
  return packageDocx(body, A4);
}

/** Surat resmi standar (tata naskah dinas). */
export function defaultSuratDocx() {
  const sig = { ind: { left: 5670 }, after: 0 };
  const body = [
    p("NAMA ORGANISASI", { align: "center", bold: true, size: 14, after: 0 }),
    p("Alamat lengkap · Telepon · Email", { align: "center", size: 9, after: 240, border: "bottom-double" }),
    p("Kota, 1 Januari 2026", { align: "right", after: 160 }),
    p("Nomor\t: 001/ORG/I/2026", { tabs: [1134], ind: { left: 1276, hanging: 1276 }, after: 0 }),
    p("", { after: 0 }),
    p("Yth. Nama Penerima", { before: 240, after: 0 }),
    p("di tempat", { after: 240 }),
    p("Dengan hormat,", { after: 120 }),
    p("Paragraf isi surat ditulis dengan bahasa baku, jelas, dan sopan.", { align: "both", after: 120 }),
    p("Hari, tanggal\t: Senin, 1 Januari 2026", { tabs: [2268], ind: { left: 2410, hanging: 1843 }, after: 0 }),
    p("Hormat kami,", { ...sig, before: 360 }),
    p("Jabatan Penandatangan", { ...sig, after: 1000 }),
    p("Nama Penandatangan", { ...sig, bold: true, underline: true }),
  ].join("");
  return packageDocx(body, A4);
}

/** Penanda yang ada di sertifikat bawaan, urut sesuai tampilan. */
export const CERT_PLACEHOLDERS = ["Nomor", "Nama", "Peran", "Acara", "Tanggal", "Tempat", "Jabatan", "Penandatangan"];

/** Sertifikat standar A4 landscape dengan bingkai emas. */
export function defaultCertDocx() {
  const c = { align: "center" };
  const body = [
    p("No. {{Nomor}}", { align: "right", size: 9, color: "8A7A5C", after: 200 }),
    p("SERTIFIKAT", { ...c, bold: true, size: 40, spacing: 160, color: "2A2216", before: 200, after: 0 }),
    p("PENGHARGAAN", { ...c, bold: true, size: 11, spacing: 120, color: "A07A3A", after: 360 }),
    p("Diberikan kepada", { ...c, size: 12, color: "6B5D45", after: 120 }),
    p("{{Nama}}", { ...c, bold: true, italic: true, size: 34, font: "Georgia", color: "1E1810", border: "bottom-gold", ind: { left: 3400, right: 3400 }, after: 240 }),
    p("atas partisipasinya sebagai {{Peran}} dalam {{Acara}} yang diselenggarakan pada {{Tanggal}} di {{Tempat}}.", { ...c, size: 12, color: "4A3F2E", ind: { left: 1700, right: 1700 }, after: 600 }),
    p("{{Tempat}}, {{Tanggal}}", { ...c, size: 11, after: 0 }),
    p("{{Jabatan}}", { ...c, size: 11, after: 900 }),
    p("{{Penandatangan}}", { ...c, bold: true, underline: true, size: 12, after: 0 }),
  ].join("");
  return packageDocx(body, A4_LANDSCAPE);
}

/** Template bawaan per jenis dokumen. */
export function builtinTemplate(docType) {
  if (docType === "surat") return defaultSuratDocx();
  if (docType === "cert") return defaultCertDocx();
  return defaultTemplateDocx();
}
