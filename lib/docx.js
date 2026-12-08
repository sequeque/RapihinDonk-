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

function paraInfo(pXml, styleNames) {
  const pPr = (pXml.match(/<w:pPr>[\s\S]*?<\/w:pPr>/) || [""])[0];
  const styleId = (pPr.match(/<w:pStyle w:val="([^"]+)"/) || [])[1];
  const align = (pPr.match(/<w:jc w:val="([^"]+)"/) || [])[1];
  const list = /<w:numPr>/.test(pPr);
  const textRuns = runs(pXml).filter((r) => /<w:t[\s>]/.test(r));
  const bold = textRuns.length > 0 && textRuns.every((r) => isBoldRPr(getRPr(r)));
  const sizeM = (textRuns[0] && getRPr(textRuns[0]).match(/<w:sz w:val="(\d+)"/)) || pPr.match(/<w:sz w:val="(\d+)"/);
  return {
    text: paraText(pXml),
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
  return { rows };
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
  return {
    files, blocks,
    prefix: docXml.slice(0, bodyInnerStart),
    suffix: (sectPr ? sectPr.xml : "") + docXml.slice(bodyClose),
  };
}

/** Human/AI readable description of the template blocks. */
export function describeTemplate(tpl) {
  const lines = [];
  const cut = (s, n = 220) => { const t = s.replace(/\n/g, "⏎").replace(/\t/g, "⇥"); return t.length > n ? t.slice(0, n) + "…" : t; };
  for (const b of tpl.blocks) {
    if (b.kind === "p") {
      const i = b.info;
      const tags = [i.style && `style=${i.style}`, i.align && `align=${i.align}`, i.bold && "bold",
        i.size && `${i.size}pt`, i.list && "list-item", i.image && "HAS-IMAGE"].filter(Boolean).join(" ");
      lines.push(`[${b.id}] P ${tags} | "${cut(i.text)}"`);
    } else if (b.kind === "table") {
      const r = b.info.rows;
      lines.push(`[${b.id}] TABLE ${r.length} rows x ${r[0]?.length || 0} cols`);
      r.slice(0, 4).forEach((row, ri) => lines.push(`     row${ri}${row.some((c) => c.bold || c.shaded) ? " (header-style)" : ""}: ` +
        row.map((c) => `"${cut(c.text, 80)}"`).join(" | ")));
      if (r.length > 4) lines.push(`     … ${r.length - 4} more rows`);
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

function buildRuns(text, baseRPr) {
  text = clean(text);
  const hasMarkup = text.includes("**");
  const parts = hasMarkup ? text.split("**") : [text];
  let out = "";
  parts.forEach((seg, idx) => {
    if (!seg) return;
    const rPr = hasMarkup ? setBold(baseRPr, idx % 2 === 1) : baseRPr || "";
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
  return `${stripIds(open)}${pPr}${buildRuns(text ?? "", base)}</w:p>`;
}

function renderCell(tcXml, text) {
  const { open, body } = inner({ xml: tcXml });
  const kids = children(body);
  const tcPr = kids.find((k) => k.name === "w:tcPr")?.xml || "";
  const protoP = kids.find((k) => k.name === "w:p")?.xml || "<w:p></w:p>";
  const lines = String(text ?? "").split("\n");
  return `${open}${tcPr}${lines.map((l) => renderParagraph(protoP, l)).join("")}</w:tc>`;
}

function renderRow(trXml, cells) {
  const { open, body } = inner({ xml: trXml });
  const kids = children(body);
  const pre = kids.filter((k) => k.name === "w:trPr" || k.name === "w:tblPrEx").map((k) => k.xml).join("");
  const protoCells = kids.filter((k) => k.name === "w:tc");
  if (!protoCells.length) return trXml;
  const n = Math.max(protoCells.length, cells.length);
  let out = "";
  for (let j = 0; j < n; j++) out += renderCell(protoCells[Math.min(j, protoCells.length - 1)].xml, cells[j] ?? "");
  return `${stripIds(open)}${pre}${out}</w:tr>`;
}

export function renderTable(tblXml, rows, headerRows) {
  const { open, body } = inner({ xml: tblXml });
  const kids = children(body);
  const pre = kids.filter((k) => k.name !== "w:tr").map((k) => k.xml).join("");
  const protoRows = kids.filter((k) => k.name === "w:tr");
  if (!protoRows.length) return tblXml;
  // header rows map 1:1 onto the template's first rows; body rows use the first
  // non-header template row (so zebra/last-row quirks don't spread).
  const h = Math.min(headerRows ?? 1, protoRows.length - 1 < 0 ? 0 : protoRows.length - 1);
  const bodyProto = protoRows[Math.min(h, protoRows.length - 1)];
  const out = rows.map((cells, i) =>
    renderRow(i < h ? protoRows[i].xml : bodyProto.xml, (cells || []).map((c) => String(c ?? "")))).join("");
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
  for (const blk of plan.blocks || []) {
    let src = byId.get(Number(blk.like));
    if (!src) src = blk.rows ? tpl.blocks.find((b) => b.kind === "table") || firstP : firstP;
    if (!src) continue;
    if (blk.keep || src.kind === "other" || (src.kind === "p" && src.info.image && blk.text == null)) {
      bodyXml += src.xml;
      preview.push(src.kind === "table" ? { type: "table", rows: src.info.rows.map((r) => r.map((c) => c.text)), header: 1 }
        : { type: "p", text: src.info.text, ...pick(src.info), image: src.info.image });
      lastWasTable = src.kind === "table";
      continue;
    }
    if (src.kind === "table") {
      const rows = Array.isArray(blk.rows) ? blk.rows : [[blk.text ?? ""]];
      const headerRows = blk.headerRows ?? 1;
      if (lastWasTable) bodyXml += "<w:p/>"; // Word merges adjacent tables otherwise
      bodyXml += renderTable(src.xml, rows, headerRows);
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
