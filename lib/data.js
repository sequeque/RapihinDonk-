// Membaca data penerima dari Google Sheets (link), file Excel (.xlsx) / CSV, atau teks.
import { readZip } from "./zip.js";

const MAX_ROWS = 1000;
const MAX_BYTES = 8 * 1024 * 1024;

export function parseCsv(text) {
  text = String(text || "").replace(/^﻿/, "");
  const first = text.split(/\r?\n/, 1)[0] || "";
  const delim = [",", ";", "\t"].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const colIndex = (ref) => {
  const letters = (ref.match(/^[A-Z]+/) || ["A"])[0];
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};
const xdec = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&amp;/g, "&");
const tText = (xml) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => xdec(m[1])).join("");

export function parseXlsx(buffer) {
  const files = readZip(buffer);
  const shared = [...(files.get("xl/sharedStrings.xml")?.toString("utf8") || "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => tText(m[1]));
  // lembar pertama di workbook
  let sheetPath = "xl/worksheets/sheet1.xml";
  const wb = files.get("xl/workbook.xml")?.toString("utf8") || "";
  const rid = (wb.match(/<sheet\b[^>]*r:id="([^"]+)"/) || [])[1];
  const rels = files.get("xl/_rels/workbook.xml.rels")?.toString("utf8") || "";
  const target = rid && (rels.match(new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*Target="([^"]+)"`)) ||
                         rels.match(new RegExp(`<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${rid}"`)) || [])[1];
  if (target) sheetPath = target.startsWith("/") ? target.slice(1) : "xl/" + target.replace(/^\.\//, "");
  const sheet = files.get(sheetPath)?.toString("utf8");
  if (!sheet) throw new Error("Lembar pertama di file Excel tidak ditemukan.");
  const rows = [];
  for (const r of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1], body = c[2] || "";
      const ref = (attrs.match(/\br="([A-Z]+\d+)"/) || [])[1];
      const t = (attrs.match(/\bt="(\w+)"/) || [])[1];
      const v = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      let val = "";
      if (t === "s") val = shared[+v] ?? "";
      else if (t === "inlineStr") val = tText(body);
      else if (v !== undefined) val = xdec(v);
      row[ref ? colIndex(ref) : row.length] = val;
    }
    rows.push(Array.from(row, (x) => x ?? ""));
  }
  return rows;
}

/** Baris pertama yang terisi = judul kolom. */
export function toTable(rows) {
  rows = rows.map((r) => r.map((c) => String(c ?? "").trim()));
  const start = rows.findIndex((r) => r.some(Boolean));
  if (start < 0) throw new Error("Data penerima kosong.");
  const header = rows[start];
  const width = Math.max(...rows.map((r) => r.length));
  const columns = Array.from({ length: width }, (_, i) => header[i] || `Kolom ${i + 1}`);
  const body = rows.slice(start + 1).filter((r) => r.some(Boolean)).map((r) => columns.map((_, i) => r[i] || ""));
  if (!body.length) throw new Error("Data penerima belum punya baris isi (selain judul kolom).");
  return { columns, rows: body.slice(0, MAX_ROWS), total: body.length };
}

function sheetsCsvUrl(url) {
  const u = String(url).trim();
  const m = u.match(/docs\.google\.com\/spreadsheets\/d\/([\w-]+)/);
  if (m) {
    const gid = (u.match(/[#&?]gid=(\d+)/) || [])[1];
    return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv${gid ? `&gid=${gid}` : ""}`;
  }
  if (/^https?:\/\//i.test(u)) return u;
  throw new Error("Link tidak dikenali. Gunakan link Google Sheets.");
}

/** input: {kind:'link', url} | {kind:'file', name, base64} | {kind:'text', text} */
export async function resolveData(input) {
  if (!input) throw new Error("Data penerima belum diisi.");
  if (input.kind === "text") return toTable(parseCsv(input.text));
  let buf;
  if (input.kind === "file") buf = Buffer.from(String(input.base64 || ""), "base64");
  else if (input.kind === "link") {
    const res = await fetch(sheetsCsvUrl(input.url), { redirect: "follow" });
    if (!res.ok) throw new Error(`Gagal membuka link (HTTP ${res.status}). Pastikan aksesnya "Siapa saja yang memiliki link".`);
    buf = Buffer.from(await res.arrayBuffer());
    if (/<html/i.test(buf.subarray(0, 2000).toString("utf8")))
      throw new Error('Sheet belum bisa dibaca. Ubah akses berbagi menjadi "Siapa saja yang memiliki link — Viewer".');
  } else throw new Error("Jenis data tidak dikenal.");
  if (!buf.length) throw new Error("File data kosong.");
  if (buf.length > MAX_BYTES) throw new Error("File data terlalu besar (maks 8 MB).");
  if (buf[0] === 0x50 && buf[1] === 0x4b) return toTable(parseXlsx(buf));
  if (buf.length > 8 && buf.readUInt32BE(0) === 0xd0cf11e0) throw new Error("File .xls lama belum didukung. Simpan ulang sebagai .xlsx atau .csv.");
  return toTable(parseCsv(buf.toString("utf8")));
}
