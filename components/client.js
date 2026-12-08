// Utilitas sisi browser: request API, file, penyimpanan lokal, unduhan, ZIP.
export const MAX_MB = 3;

export function readFileB64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] || "");
    r.onerror = () => reject(new Error("Gagal membaca file."));
    r.readAsDataURL(file);
  });
}

export async function post(url, body) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  let data;
  try { data = await res.json(); } catch { throw new Error(res.status === 413 ? `File terlalu besar (maks ±${MAX_MB} MB).` : `Server error (${res.status}).`); }
  if (!res.ok || data.error) throw new Error(data.error || `Server error (${res.status}).`);
  return data;
}

/** Hapus objek File (tidak bisa dikirim sebagai JSON). */
export const plain = (input) => { if (!input) return input; const { file, ...rest } = input; return rest; };

// ---------- localStorage ----------
const LEGACY_KEY = "mom-rapi:template:v1";
const tplKey = (type) => `rd:template:${type}`;

export function loadSavedTemplate(type) {
  try {
    let s = JSON.parse(localStorage.getItem(tplKey(type)) || "null");
    if (!s && type === "mom") { // pindahkan template versi lama
      s = JSON.parse(localStorage.getItem(LEGACY_KEY) || "null");
      if (s?.input) { localStorage.setItem(tplKey(type), JSON.stringify({ ...s, uses: 0 })); localStorage.removeItem(LEGACY_KEY); }
    }
    return s?.input ? s : null;
  } catch { return null; }
}
export function saveTemplate(type, s) {
  try { localStorage.setItem(tplKey(type), JSON.stringify(s)); return true; } catch { return false; }
}
export function removeTemplate(type) { try { localStorage.removeItem(tplKey(type)); } catch {} }

export function loadHistory() {
  try { return JSON.parse(localStorage.getItem("rd:history") || "[]"); } catch { return []; }
}
export function pushHistory(item) {
  try {
    const h = [{ ...item, at: Date.now() }, ...loadHistory()].slice(0, 6);
    localStorage.setItem("rd:history", JSON.stringify(h));
  } catch {}
}

export function timeAgo(ts) {
  const s = Math.max(1, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return "baru saja";
  const m = Math.round(s / 60); if (m < 60) return `${m} menit lalu`;
  const h = Math.round(m / 60); if (h < 24) return `${h} jam lalu`;
  const d = Math.round(h / 24); if (d < 7) return `${d} hari lalu`;
  return new Date(ts).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

// ---------- unduhan ----------
export function b64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}
export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export function downloadBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ---------- ZIP sederhana (tanpa kompresi; isi .docx sudah terkompresi) ----------
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

/** files: [{name, bytes: Uint8Array}] → Blob .zip */
export function makeZip(files) {
  const enc = new TextEncoder();
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts = [], central = [];
  let offset = 0;
  const used = new Set();
  for (const f of files) {
    let name = f.name, n = 2;
    while (used.has(name.toLowerCase())) name = f.name.replace(/(\.\w+)?$/, ` (${n++})$1`);
    used.add(name.toLowerCase());
    const nb = enc.encode(name), data = f.bytes, crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(10, dosTime, true); h.setUint16(12, dosDate, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nb.length, true);
    parts.push(h, nb, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(12, dosTime, true); c.setUint16(14, dosDate, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nb.length, true); c.setUint32(42, offset, true);
    central.push(c, nb);
    offset += 30 + nb.length + data.length;
  }
  const size = central.reduce((s, x) => s + x.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, size, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end], { type: "application/zip" });
}

// ---------- tanggal ----------
export const todayLong = () => new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
export const romanMonth = () => ROMAN[new Date().getMonth()];
