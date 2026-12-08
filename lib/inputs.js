// Normalises user inputs (uploaded file, Google Docs/Drive link, pasted text).
import { docxToText } from "./docx.js";

const MAX_BYTES = 8 * 1024 * 1024;

function sniff(buf, name = "") {
  if (buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b) return "docx";
  if (buf.slice(0, 5).toString("latin1") === "%PDF-") return "pdf";
  if (/\.(docx)$/i.test(name)) return "docx";
  if (/\.(pdf)$/i.test(name)) return "pdf";
  if (buf.length > 8 && buf.readUInt32BE(0) === 0xd0cf11e0)
    throw new Error(`"${name || "File"}" berformat .doc lama. Simpan ulang sebagai .docx lalu upload lagi.`);
  return "text";
}

function googleExportUrl(url) {
  const u = String(url).trim();
  let m = u.match(/docs\.google\.com\/document\/(?:u\/\d+\/)?d\/([\w-]+)/);
  if (m) return { url: `https://docs.google.com/document/d/${m[1]}/export?format=docx`, name: "google-doc.docx" };
  m = u.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:.*&)?id=)([\w-]+)/);
  if (m) return { url: `https://drive.google.com/uc?export=download&id=${m[1]}`, name: "drive-file" };
  if (/^https?:\/\//i.test(u)) return { url: u, name: u.split("/").pop() || "link" };
  throw new Error("Link tidak dikenali. Gunakan link Google Docs / Google Drive.");
}

async function fetchLink(link) {
  const { url, name } = googleExportUrl(link);
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) throw new Error(`Gagal membuka link (HTTP ${res.status}). Pastikan aksesnya "Siapa saja yang memiliki link".`);
  const ct = res.headers.get("content-type") || "";
  const buf = Buffer.from(await res.arrayBuffer());
  if (ct.includes("text/html") && /<html/i.test(buf.slice(0, 2000).toString("utf8")))
    throw new Error('Dokumen di link belum bisa dibaca. Ubah akses berbagi menjadi "Siapa saja yang memiliki link — Viewer", lalu coba lagi.');
  if (buf.length > MAX_BYTES) throw new Error("Dokumen di link terlalu besar (maks 8 MB).");
  return { buf, name };
}

/**
 * input: {kind:'file', name, base64} | {kind:'link', url} | {kind:'text', text}
 * returns {type:'docx'|'pdf'|'text', buffer?, text, name}
 */
export async function resolveInput(input, label) {
  if (!input) throw new Error(`${label} belum diisi.`);
  if (input.kind === "text") {
    const text = String(input.text || "").trim();
    if (!text) throw new Error(`${label} masih kosong.`);
    return { type: "text", text, name: "teks" };
  }
  let buf, name;
  if (input.kind === "file") {
    buf = Buffer.from(String(input.base64 || ""), "base64");
    name = input.name || "file";
  } else if (input.kind === "link") {
    ({ buf, name } = await fetchLink(input.url));
  } else throw new Error(`${label}: jenis input tidak dikenal.`);
  if (!buf?.length) throw new Error(`${label}: file kosong.`);
  const type = sniff(buf, name);
  if (type === "docx") return { type, buffer: buf, text: docxToText(buf), name };
  if (type === "pdf") return { type, buffer: buf, text: "", name };
  return { type: "text", text: buf.toString("utf8"), name };
}
