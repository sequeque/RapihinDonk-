// Mengisi penanda {{Nama}}, {{Nomor}}, ... di template .docx (untuk sertifikat / dokumen massal).
// Word sering memecah satu penanda ke beberapa "run"; paragraf yang berisi penanda
// digabung ulang memakai format run teks pertamanya, sehingga penanda tetap terganti.
import { readZip, writeZip } from "./zip.js";
import { paraText, renderParagraph } from "./docx.js";

const PH = /\{\{\s*([^{}]+?)\s*\}\}/g;
// paragraf paling dalam (tanpa <w:p> lain di dalamnya, mis. paragraf di dalam text box)
const PARA = /<w:p\b(?:(?!<w:p\b)[\s\S])*?<\/w:p>/g;
const PARTS = /^word\/(document|header\d*|footer\d*)\.xml$/;
const norm = (k) => String(k).trim().toLowerCase();
const xesc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Daftar nama penanda unik di template, urut kemunculan. */
export function findPlaceholders(buffer) {
  const files = readZip(buffer);
  const seen = new Map();
  for (const [name, data] of files) {
    if (!PARTS.test(name)) continue;
    for (const pXml of data.toString("utf8").match(PARA) || []) {
      for (const m of paraText(pXml).matchAll(PH)) if (!seen.has(norm(m[1]))) seen.set(norm(m[1]), m[1].trim());
    }
  }
  return [...seen.values()];
}

function fillXml(xml, values) {
  const get = (m, k) => {
    const v = values[norm(k)];
    return v === undefined || v === null ? m : String(v);
  };
  return xml.replace(PARA, (pXml) => {
    const text = paraText(pXml);
    if (!text.includes("{{")) return pXml;
    // paragraf dengan gambar/objek: ganti di dalam <w:t> saja agar gambarnya tidak hilang
    if (/<w:drawing|<w:pict|<w:object/.test(pXml))
      return pXml.replace(/(<w:t(?:\s[^>]*)?>)([\s\S]*?)(<\/w:t>)/g, (_, a, t, b) => a + t.replace(PH, (m, k) => xesc(get(m, k))) + b);
    return renderParagraph(pXml, text.replace(PH, get));
  });
}

const lower = (values) => Object.fromEntries(Object.entries(values || {}).map(([k, v]) => [norm(k), v]));

/** Satu dokumen terisi. */
export function fillDocx(buffer, values) {
  const files = readZip(buffer);
  const v = lower(values);
  for (const [name, data] of files) if (PARTS.test(name)) files.set(name, Buffer.from(fillXml(data.toString("utf8"), v), "utf8"));
  return writeZip(files);
}

/** Banyak penerima digabung jadi satu .docx, satu halaman (section) per penerima. */
export function mergeFilled(buffer, valuesList) {
  const files = readZip(buffer);
  const doc = files.get("word/document.xml").toString("utf8");
  const bodyOpen = doc.search(/<w:body\s*>/);
  const bodyStart = doc.indexOf(">", bodyOpen) + 1;
  const bodyEnd = doc.lastIndexOf("</w:body>");
  const body = doc.slice(bodyStart, bodyEnd);
  const sectStart = body.lastIndexOf("<w:sectPr");
  const content = sectStart >= 0 ? body.slice(0, sectStart) : body;
  const sectPr = sectStart >= 0 ? body.slice(sectStart) : "";
  const pageBreak = `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`;
  let docPrId = 1000;
  const parts = valuesList.map((vals) => fillXml(content, lower(vals))
    .replace(/(<wp:docPr\b[^>]*\bid=")\d+/g, (_, a) => a + docPrId++)); // id gambar harus unik
  files.set("word/document.xml", Buffer.from(doc.slice(0, bodyStart) + parts.join(pageBreak) + sectPr + doc.slice(bodyEnd), "utf8"));
  // kop/footer dipakai bersama: isi dengan data penerima pertama
  const first = lower(valuesList[0]);
  for (const [name, data] of files) if (/^word\/(header|footer)\d*\.xml$/.test(name)) files.set(name, Buffer.from(fillXml(data.toString("utf8"), first), "utf8"));
  return writeZip(files);
}
