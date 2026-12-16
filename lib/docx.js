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

export function paraInfo(pXml, styleNames = {}) {
  const pPr = (pXml.match(/<w:pPr>[\s\S]*?<\/w:pPr>/) || [""])[0];
  const styleId = (pPr.match(/<w:pStyle w:val="([^"]+)"/) || [])[1];
  const align = (pPr.match(/<w:jc w:val="([^"]+)"/) || [])[1];
  // "List Paragraph" tanpa penomoran bukan daftar; "List Bullet/Number" punya penomoran dari gayanya
  const list = /<w:numPr>/.test(pPr) || /bullet|number|daftar/i.test(styleNames[styleId] || styleId || "");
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

export function tableInfo(tblXml, styleNames = {}) {
  const { body } = inner({ xml: tblXml });
  const rows = children(body).filter((c) => c.name === "w:tr").map((tr) =>
    children(inner(tr).body).filter((c) => c.name === "w:tc").map((tc) => {
      const ps = children(inner(tc).body).filter((c) => c.name === "w:p");
      const infos = ps.map((p) => paraInfo(p.xml, styleNames));
      const shaded = /<w:shd [^>]*w:fill="(?!auto|FFFFFF|ffffff)[0-9A-Fa-f]{6}"/.test(tc.xml);
      // beberapa paragraf berbeda gaya dalam satu sel → tandai agar AI bisa meniru
      const multi = infos.length > 1 && new Set(infos.map((i) => `${i.bold}|${i.list}`)).size > 1;
      const shown = infos.map((i) => !multi || !i.text.trim() ? i.text : i.list ? `• ${i.text}` : i.bold ? `**${i.text}**` : i.marked || i.text);
      return { text: infos.map((i) => i.text).join("\n"), shown: shown.join("\n"), bold: infos.some((i) => i.text.trim()) && infos.filter((i) => i.text.trim()).every((i) => i.bold), shaded,
               align: infos[0]?.align, nested: /<w:tbl>/.test(inner(tc).body) };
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
  // formulir: struktur baris beragam (sel gabungan, judul bagian di dalam tabel)
  const form = !signature && new Set(rows.map((r) => r.length)).size >= 3 && rows.length >= 4;
  return { rows, labelValue: labelValue && !form, headerRows: form ? 0 : headerRows, signature, form };
}

export function readStyleNames(files) {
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
  const labelTabs = findLabelTabs(blocks);
  const headerText = [...files.keys()].filter((k) => /^word\/header\d*\.xml$/.test(k))
    .map((k) => paraText(files.get(k).toString("utf8").replace(/<\/w:p>/g, "\n</w:p>").replace(/<w:p\b/g, "<w:t>\n</w:t><w:p")))
    .join("\n").split("\n").map((x) => x.trim()).filter(Boolean);
  return {
    files, blocks, labelTabs, headerText: [...new Set(headerText)].slice(0, 8),
    prefix: docXml.slice(0, bodyInnerStart),
    suffix: (sectPr ? sectPr.xml : "") + docXml.slice(bodyClose),
  };
}

/** Human/AI readable description of the template blocks. */
export function describeTemplate(tpl) {
  const lines = [];
  if (tpl.headerText?.length) lines.push(`(Kop/header halaman, tidak diubah: ${tpl.headerText.join(" · ")})`);
  const cut = (s, n = 220) => { const t = s.replace(/\n/g, "⏎").replace(/\t/g, "⇥"); return t.length > n ? t.slice(0, n) + "…" : t; };
  let kitShown = false;
  for (const b of tpl.blocks) {
    if (b.kit && !kitShown) {
      kitShown = true;
      lines.push(`\n=== BLOK TAMBAHAN (gaya & font template ini; pakai untuk struktur yang belum ada contohnya di template, mis. isi HASIL RAPAT) ===`);
    }
    if (b.kit && b.kind === "p") { lines.push(`[${b.id}] P KIT ${b.info.list ? "list-item (nomor/bullet otomatis) " : ""}| ${b.info.kitLabel}`); continue; }
    if (b.kind === "p") {
      const i = b.info;
      const tags = [i.style && `style=${i.style}`, i.align && `align=${i.align}`, i.bold && "bold", i.italic && "italic",
        i.size && `${i.size}pt`, i.list && "list-item", i.marked && "LABEL-TEBAL+ISI", i.image && "HAS-IMAGE",
        !i.text.trim() && !i.image && "spasi-kosong", isLabelLine(i.text) && "BARIS-LABEL"].filter(Boolean).join(" ");
      lines.push(`[${b.id}] P ${tags} | "${cut(i.marked || i.text)}"`);
    } else if (b.kind === "table") {
      const { rows: r, labelValue, headerRows, signature } = b.info;
      const cols = Math.max(0, ...r.map((x) => x.length));
      const { form } = b.info;
      const kind = form ? 'FORMULIR (baris beragam: tiap baris tulis {"like": nomor baris, "cells": [...]})'
        : signature ? "TANDA-TANGAN" : labelValue ? "LABEL-ISI (kolom 1 = label tetap, tanpa header)" : `DATA (headerRows=${headerRows})`;
      lines.push(`[${b.id}] TABLE ${kind} | ${r.length} rows x ${cols} cols`);
      const show = r.length > 14 ? [...r.slice(0, 12), null, r[r.length - 1]] : r;
      show.forEach((row, k) => {
        if (!row) return lines.push(`     … ${r.length - 13} baris lain dengan format sama`);
        const ri = r.indexOf(row);
        const hstyle = row.filter((c) => c.text.trim()).length > 0 && row.filter((c) => c.text.trim()).every((c) => c.bold || c.shaded);
        const tag = form ? ` [${row.length} sel${hstyle ? ", judul/header" : ""}]`
          : !labelValue && ri < headerRows ? " (header)" : row.length < cols ? ` (baris grup, ${row.length} sel)` : "";
        lines.push(`     row${ri}${tag}: ` + row.map((c) => `"${cut(c.shown ?? c.text, form ? 160 : 80)}"${c.nested ? " (berisi tabel)" : ""}`).join(" | "));
      });
    } else {
      lines.push(`[${b.id}] OTHER (content control) | "${cut(b.info.text)}"`);
    }
  }
  return lines.join("\n");
}

// ---------- baris label "Label<tab>: isi" ----------
const LABEL_RE = /^\s*([^\t:\n]{1,40}?)\s*\t+\s*:[ \t]*/;
export const isLabelLine = (t) => LABEL_RE.test(String(t || ""));

/** Posisi tab ":" dan isi yang dipakai semua baris label, supaya titik dua sejajar. */
function findLabelTabs(blocks) {
  const labels = blocks.filter((b) => b.kind === "p" && isLabelLine(b.info.text));
  if (!labels.length) return null;
  const counts = new Map();
  for (const b of labels) {
    const tabs = [...((b.xml.match(/<w:pPr>[\s\S]*?<\/w:pPr>/) || [""])[0]).matchAll(/<w:tab w:val="(?:left|start)" w:pos="(\d+)"\/>/g)].map((m) => +m[1]).sort((a, c) => a - c);
    if (tabs.length) counts.set(tabs.join(","), (counts.get(tabs.join(",")) || 0) + 1);
  }
  const maxLabel = Math.max(...labels.map((b) => b.info.text.match(LABEL_RE)[1].trim().length));
  const need = Math.round(maxLabel * 115 + 180); // perkiraan lebar label terpanjang (twips)
  const common = [...counts.entries()].sort((a, c) => c[1] - a[1])[0]?.[0]?.split(",").map(Number) || [];
  const colon = common.find((t) => t >= need) || Math.max(need, 1134);
  const value = common.find((t) => t > colon + 150) || colon + 284;
  return { colon, value };
}

const PPR_ORDER = ["pStyle", "keepNext", "keepLines", "pageBreakBefore", "framePr", "widowControl", "numPr", "suppressLineNumbers", "pBdr", "shd", "tabs",
  "suppressAutoHyphens", "kinsoku", "wordWrap", "overflowPunct", "topLinePunct", "autoSpaceDE", "autoSpaceDN", "bidi", "adjustRightInd", "snapToGrid",
  "spacing", "ind", "contextualSpacing", "mirrorIndents", "suppressOverlap", "jc", "textDirection", "textAlignment", "textboxTightWrap", "outlineLvl", "divId", "cnfStyle", "rPr", "sectPr", "pPrChange"];

/** Ganti/isi satu elemen pPr dengan urutan skema yang benar. */
function setPPr(pPrXml, name, xml) {
  let body = (pPrXml.match(/^<w:pPr>([\s\S]*)<\/w:pPr>$/) || [, ""])[1];
  const kids = children(body);
  const out = kids.filter((k) => k.name !== `w:${name}`);
  if (xml) out.push({ name: `w:${name}`, xml });
  const rank = (k) => { const i = PPR_ORDER.indexOf(k.name.replace("w:", "")); return i < 0 ? 99 : i; };
  return `<w:pPr>${out.map((k, i) => [k, i]).sort((a, c) => rank(a[0]) - rank(c[0]) || a[1] - c[1]).map(([k]) => k.xml).join("")}</w:pPr>`;
}

/** Rapikan baris label: titik dua & isi sejajar, isi beberapa baris menjorok di bawah isi. */
function labelLine(pXml, text, tabs) {
  const m = String(text).match(LABEL_RE);
  if (!m || !tabs) return { pXml, text };
  const value = String(text).slice(m[0].length).replace(/^\s+/, "");
  const pPr = (pXml.match(/<w:pPr>[\s\S]*?<\/w:pPr>/) || ["<w:pPr></w:pPr>"])[0];
  const ind = pPr.match(/<w:ind\b[^>]*\/>/)?.[0] || "";
  const left = +(ind.match(/w:(?:left|start)="(-?\d+)"/)?.[1] || 0), hang = +(ind.match(/w:hanging="(\d+)"/)?.[1] || 0);
  const first = left - hang; // posisi awal label (dipertahankan)
  const clears = [...((pPr.match(/<w:tabs>[\s\S]*?<\/w:tabs>/) || [""])[0]).matchAll(/<w:tab w:val="clear"[^>]*\/>/g)].map((x) => x[0]).join("");
  let np = setPPr(pPr, "tabs", `<w:tabs>${clears}<w:tab w:val="left" w:pos="${tabs.colon}"/><w:tab w:val="left" w:pos="${tabs.value}"/></w:tabs>`);
  np = setPPr(np, "ind", `<w:ind w:left="${tabs.value}" w:hanging="${tabs.value - first}"/>`);
  return { pXml: pXml.replace(pPr, np), text: `${m[1].trim()}\t:\t${value}` };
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
  // paragraf bernomor otomatis: buang nomor/bullet yang diketik manual agar tidak dobel
  if (/<w:numPr>/.test(pPr) && text) text = String(text).replace(/^\s*(?:\*\*)?(?:\d{1,2}[.)]|[a-zA-Z][.)]|[•o▪◦\-–])\s+(?=\S)/, (mm) => (mm.includes("**") ? "**" : ""));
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
  if (/<w:tbl>/.test(body) && text == null) return `${open}${tcPr}${body.slice(body.indexOf(tcPr) + tcPr.length)}</w:tc>`;
  const ps = kids.filter((k) => k.name === "w:p").map((k) => ({ xml: k.xml, info: paraInfo(k.xml, {}) }));
  if (!ps.length) ps.push({ xml: "<w:p></w:p>", info: { text: "" } });
  const filled = ps.filter((p) => p.info.text.trim());
  const pickP = (line) => {
    const t = line.trim();
    if (/^[•\-–]\s/.test(t)) { const l = ps.find((p) => p.info.list); if (l) return [l.xml, t.replace(/^[•\-–]\s+/, "")]; }
    if (/^\*\*[^*]+\*\*$/.test(t)) { const b = ps.find((p) => p.info.bold); if (b) return [b.xml, t.slice(2, -2)]; }
    if (!t) return [(ps.find((p) => !p.info.text.trim()) || ps[0]).xml, ""];
    const plain = filled.find((p) => !p.info.bold && !p.info.list);
    return [(plain || filled[0] || ps[0]).xml, line];
  };
  const lines = String(text ?? "").split("\n");
  const single = ps.length === 1 || new Set(filled.map((p) => `${p.info.bold}|${p.info.list}`)).size <= 1;
  return `${open}${tcPr}${lines.map((l, i) => {
    if (single) return renderParagraph((ps[Math.min(i, ps.length - 1)].info.text.trim() || !filled.length ? ps[Math.min(i, ps.length - 1)] : filled[0]).xml, l);
    const [px, tx] = pickP(l); return renderParagraph(px, tx);
  }).join("")}</w:tc>`;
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
  let cursor = 0, prev = -1;
  const isHead = (k) => { const r = info.rows?.[k] || []; const f = r.filter((c) => c.text.trim()); return f.length > 0 && f.every((c) => c.bold || c.shaded); };
  const out = rows.map((row, i) => {
    const explicit = row && !Array.isArray(row) && typeof row === "object" ? Number(row.like) : NaN;
    let cells = (Array.isArray(row) ? row : row?.cells || [row?.text ?? ""]).map((c) => String(c ?? ""));
    let proto;
    if (info.form) {
      let k = explicit >= 0 && explicit < protoRows.length ? explicit : -1;
      if (k < 0) {
        // baris berulang (data): pakai lagi baris sebelumnya bila bentuknya sama dan bukan judul
        if (prev >= 0 && protoN[prev] === cells.length && !isHead(prev)) k = prev;
        else {
          k = protoN.findIndex((n, j) => j >= cursor && n === cells.length);
          if (k < 0) k = protoN.findIndex((n) => n === cells.length);
          if (k < 0) k = Math.min(cursor, protoRows.length - 1);
        }
      }
      prev = k; cursor = Math.max(cursor, k + 1);
      proto = protoRows[k];
      const n = protoN[k];
      if (cells.length > n) cells = [...cells.slice(0, n - 1), cells.slice(n - 1).join(" ")];
      while (cells.length < n) cells.push("");
      return renderRow(proto.xml, cells);
    }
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
/** AI kadang menulis baris formulir sebagai blok lepas {"like": nomorBaris, "cells": [...]}: satukan jadi tabel. */
function groupLooseRows(tpl, blocks) {
  const forms = tpl.blocks.filter((b) => b.kind === "table" && (b.info.form || b.info.rows.length > 1));
  if (!forms.length) return blocks;
  const out = [];
  let lastTable = forms[0];
  for (const b of blocks) {
    const loose = b && Array.isArray(b.cells) && !b.rows && b.text == null;
    if (!loose) {
      const src = tpl.blocks[Number(b?.like)];
      if (src?.kind === "table") lastTable = src;
      out.push(b); continue;
    }
    const prev = out[out.length - 1];
    if (prev && prev._group) prev.rows.push({ like: b.like, cells: b.cells });
    else out.push({ like: lastTable.id, rows: [{ like: b.like, cells: b.cells }], _group: true });
  }
  return out;
}

export function renderDocument(tpl, plan) {
  const byId = new Map(tpl.blocks.map((b) => [b.id, b]));
  const firstP = tpl.blocks.find((b) => b.kind === "p");
  const preview = [];
  let bodyXml = "";
  let lastWasTable = false;
  for (const blk of collapseEmpty(tpl, withFixedBlocks(tpl, groupLooseRows(tpl, plan.blocks || [])))) {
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
      preview.push({ type: "table", rows: rows.map((r) => (Array.isArray(r) ? r : r?.cells || [r?.text ?? ""]).map((c) => String(c ?? ""))), header: headerRows });
      lastWasTable = true;
    } else {
      let text = blk.text ?? (Array.isArray(blk.rows) ? blk.rows.map((r) => (Array.isArray(r) ? r : r?.cells || []).join("\t")).join("\n") : "");
      let pXml = src.xml;
      // AI kadang membuang labelnya ("\t\t: 10.00 WIB"): pakai label dari baris template yang ditiru
      const tplLabel = src.info.text.match(LABEL_RE)?.[1]?.trim();
      if (tplLabel && /^[\t ]*:/.test(text)) text = `${tplLabel}\t${text.replace(/^[\t ]+/, "")}`;
      if (tpl.labelTabs && !src.kit && isLabelLine(text)) ({ pXml, text } = labelLine(pXml, text, tpl.labelTabs));
      bodyXml += renderParagraph(pXml, text);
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
export const isHeading = (b) => b.kind === "p" && !b.info.list && !b.info.image && (b.info.bold || /heading|judul|title/i.test(b.info.style || "")) &&
  b.info.text.trim().length > 0 && b.info.text.trim().length <= 80;

/** Deretan blok kosong berurutan cukup satu (template sering punya banyak baris kosong). */
function collapseEmpty(tpl, blocks) {
  const out = [];
  for (const b of blocks) {
    const src = tpl.blocks[Number(b?.like)];
    const empty = src?.kind === "p" && !src.info.image && !b.keep && !String(b.text ?? "").trim() && !b.rows;
    const prev = out[out.length - 1];
    const prevEmpty = prev && prev._empty;
    if (empty && prevEmpty) continue;
    out.push(empty ? { ...b, _empty: true } : b);
  }
  return out;
}

function withFixedBlocks(tpl, blocks) {
  if (tpl.palette) return blocks; // palet PDF: blok contoh bukan bagian template pengguna
  const used = new Set(blocks.map((b) => Number(b.like)));
  // judul bagian template yang dilewati AI dikembalikan ke posisinya (di antara bagian sebelum & sesudahnya)
  if (!tpl.builtin) {
    const heads = tpl.blocks.filter((b) => isHeading(b) && !used.has(b.id) && /^([A-Z]|[IVX]+|\d+)[.)]\s|^[A-Z0-9 .,/&()-]{4,}$/.test(b.info.text.trim()));
    for (const h of heads) {
      const after = blocks.findIndex((x) => Number(x.like) > h.id);
      const before = blocks.some((x) => Number(x.like) < h.id);
      if (after < 0 || !before) continue;
      blocks = [...blocks.slice(0, after), { like: h.id, keep: true }, ...blocks.slice(after)];
    }
  }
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
