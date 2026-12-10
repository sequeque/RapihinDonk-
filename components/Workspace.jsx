"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, ThemeToggle } from "./ui";
import { DOCS } from "./Menu";
import { CertForm, MomForm, SuratForm, TemplatePicker, mapReady } from "./forms";
import { DocxView, CertBuiltin, CertCard, Paper } from "./Preview";
import { DOCX_MIME, b64ToBytes, downloadBlob, loadSavedTemplate, makeZip, plain, post, pushHistory, removeTemplate, romanMonth, saveTemplate, todayLong } from "./client";

export const CERT_BUILTIN = ["Nomor", "Nama", "Peran", "Acara", "Tanggal", "Tempat", "Jabatan", "Penandatangan"];

const STEPS = {
  mom: ["Membaca template", "Merapikan bahasa & menyusun agenda", "Mengisi tabel tindak lanjut", "Menerapkan format asli template"],
  surat: ["Memuat kop & template", "Menyusun salam pembuka & isi", "Merapikan bahasa sesuai tata naskah dinas", "Menerapkan format template"],
  cert: ["Membaca template", "Mengisi data setiap penerima", "Membuat nomor otomatis", "Mengemas file"],
};

const fmtDate = (iso, weekday = true) => {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00`);
  return isNaN(d) ? iso : d.toLocaleDateString("id-ID", { ...(weekday ? { weekday: "long" } : {}), day: "numeric", month: "long", year: "numeric" });
};
const fmtTime = (t) => (t ? `${t.replace(":", ".")} WIB` : "");

const tplReady = (t) => t.mode !== "upload" || (!!t.input && t.info?.ok);
const tplInput = (t, saved) => t.mode === "builtin" ? { kind: "builtin" } : t.mode === "saved" ? saved?.input : plain(t.input);

/** Nilai penanda untuk baris ke-i. */
export function certValues(s, placeholders, i) {
  const cols = s.table?.columns || [];
  const row = s.table?.rows?.[i] || [];
  const out = {};
  for (const ph of placeholders) {
    const mp = s.mapping[ph];
    if (!mp) { out[ph] = ""; continue; }
    if (mp.type === "column") out[ph] = row[cols.indexOf(mp.value)] ?? "";
    else if (mp.type === "auto") {
      const n = i + 1;
      out[ph] = String(mp.value || "{n}").replace(/\{(n+)\}/g, (_, z) => String(n).padStart(z.length, "0"));
    } else out[ph] = mp.value || "";
  }
  return out;
}
const fillName = (pattern, v) => String(pattern || "Sertifikat {{Nama}}").replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_, k) => v[k] ?? "").trim();

/** Cocokkan penanda dengan kolom data otomatis. */
function autoMap(placeholders, columns, prev, builtin) {
  const norm = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, "");
  const out = { ...prev }; // simpan isian penanda lain saat template diganti
  for (const ph of placeholders) {
    const col = columns.find((c) => norm(c) === norm(ph));
    const old = prev[ph];
    // pilihan user dipertahankan; tebakan otomatis boleh diperbarui saat kolom berubah
    if (old && !old.auto && (old.type !== "column" || columns.includes(old.value))) { out[ph] = old; continue; }
    if (col) out[ph] = { type: "column", value: col, auto: true };
    else if (old && old.type !== "column") out[ph] = old;
    else if (/^no(mor)?$/i.test(ph)) out[ph] = { type: "auto", value: `{nnn}/SERT/${romanMonth()}/${new Date().getFullYear()}`, auto: true };
    else if (/^tanggal$/i.test(ph)) out[ph] = { type: "fixed", value: todayLong(), auto: true };
    else if (builtin && /^peran$/i.test(ph)) out[ph] = { type: "fixed", value: "Peserta", auto: true };
    else out[ph] = { type: "fixed", value: "", auto: true };
  }
  return out;
}

/** Peserta per kelompok → isian untuk AI, mis. "Peserta internal (PT A)": [..]. */
function pesertaFields(m) {
  const out = {};
  const intOrg = m.internalOrg.trim() || m.org.trim();
  if (m.internal.length) out[`Peserta INTERNAL${intOrg ? ` – ${intOrg}` : " (nama kantor belum diisi)"}`] = m.internal;
  else if (intOrg) out["Instansi internal (penyelenggara)"] = intOrg;
  m.eksternal.forEach((g, i) => {
    const org = g.org.trim();
    if (g.names.length) out[`Peserta EKSTERNAL${org ? ` – ${org}` : ` ${i + 1} (nama instansi belum diisi)`}`] = g.names;
    else if (org) out[`Instansi eksternal ${i + 1}`] = org;
  });
  return out;
}

export default function Workspace({ type, s, set, go }) {
  const doc = DOCS[type];
  const [saved, setSaved] = useState(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [toast, setToast] = useState("");
  const [copied, setCopied] = useState(false);
  const runId = useRef(0);

  useEffect(() => {
    const sv = loadSavedTemplate(type);
    setSaved(sv);
    if (!s.tplInit) set({ tplInit: true, tpl: { ...s.tpl, mode: sv ? "saved" : "builtin" } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  const setTpl = (patch) => set((cur) => ({ tpl: { ...cur.tpl, ...patch } }));

  // ---- sertifikat: penanda & pemetaan ----
  const placeholders = useMemo(() => {
    if (type !== "cert") return [];
    if (s.tpl.mode === "builtin") return CERT_BUILTIN;
    if (s.tpl.mode === "saved") return saved?.placeholders || [];
    return s.tpl.info?.ok ? s.tpl.info.placeholders || [] : [];
  }, [type, s.tpl, saved]);

  useEffect(() => {
    if (type !== "cert") return;
    set((cur) => ({ mapping: autoMap(placeholders, cur.table?.columns || [], cur.mapping, cur.tpl.mode === "builtin") }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, placeholders, s.table]);

  // ketik manual → tabel (tanpa server)
  useEffect(() => {
    if (type !== "cert" || s.data.mode !== "manual") return;
    const lines = s.data.manual.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) { if (s.table) set({ table: null }); return; }
    const rows = lines.map((l) => { const [nama, ...rest] = l.split(/\t|,|;/); return [nama.trim(), rest.join(", ").trim()]; });
    const hasRole = rows.some((r) => r[1]);
    set({ table: { columns: hasRole ? ["Nama", "Peran"] : ["Nama"], rows: rows.map((r) => (hasRole ? [r[0], r[1] || "Peserta"] : [r[0]])), total: rows.length }, dataError: "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, s.data?.mode, s.data?.manual]);

  async function loadData(input) {
    set({ dataLoading: true, dataError: "", table: null });
    try { const t = await post("/api/data", { data: input }); set({ table: t, dataLoading: false, idx: 0 }); }
    catch (e) { set({ dataError: e.message, dataLoading: false }); }
  }

  // ---- progres isian ----
  const checks = type === "mom" ? [tplReady(s.tpl), !!(s.meta.judul || s.meta.tanggal || (s.meta.internal.length || s.meta.eksternal.some((g) => g.names.length))), !!s.src, true]
    : type === "surat" ? [tplReady(s.tpl), !!(s.meta.nomor || s.meta.perihal), !!s.isi.trim(), !!s.meta.ttdNama, true]
    : [tplReady(s.tpl), !!s.table, placeholders.length > 0 && placeholders.every((p) => mapReady(s.mapping[p])), true];
  const filled = checks.filter(Boolean).length;

  // ---- jalankan ----
  async function run() {
    if (s.status === "loading") return;
    const id = ++runId.current;
    set({ status: "loading", error: "", result: null });
    setStepIdx(0);
    const steps = STEPS[type];
    const timer = setInterval(() => setStepIdx((i) => Math.min(i + 1, steps.length - 1)), type === "cert" ? 500 : 4500);
    try {
      const template = tplInput(s.tpl, saved);
      if (!template) throw new Error("Pilih template terlebih dahulu.");
      if (s.tpl.mode === "upload" && !s.tpl.info?.ok) throw new Error(s.tpl.info?.error || "Template belum terbaca. Tunggu sebentar atau periksa filenya.");
      let result, histTitle, histDetail;

      if (type === "cert") {
        if (!s.table?.rows?.length) throw new Error("Masukkan data penerima terlebih dahulu.");
        const missing = placeholders.filter((p) => !mapReady(s.mapping[p]));
        if (missing.length) throw new Error(`Lengkapi isian untuk: ${missing.map((p) => `{{${p}}}`).join(", ")}.`);
        const recipients = s.table.rows.map((_, i) => { const v = certValues(s, placeholders, i); return { values: v, name: fillName(s.namePattern, v) }; });
        if (s.output === "merged") {
          const r = await post("/api/certificates", { template, recipients, output: "merged" });
          result = { blob: new Blob([b64ToBytes(r.file.base64)], { type: DOCX_MIME }), fileName: r.file.name, count: recipients.length };
        } else {
          // dikirim bertahap agar respons tetap kecil (batas ±4,5 MB per permintaan)
          const tplSize = template.base64 ? template.base64.length * 0.75 : 25000;
          const batch = Math.max(1, Math.min(50, Math.floor(2.5e6 / Math.max(tplSize, 20000))));
          const files = [];
          for (let i = 0; i < recipients.length; i += batch) {
            const r = await post("/api/certificates", { template, recipients: recipients.slice(i, i + batch), output: "files" });
            files.push(...r.files.map((f) => ({ name: f.name, bytes: b64ToBytes(f.base64) })));
            if (id !== runId.current) return;
          }
          result = { blob: makeZip(files), fileName: `Sertifikat (${files.length}).zip`, count: files.length };
        }
        histTitle = s.mapping.Acara?.type === "fixed" && s.mapping.Acara.value ? s.mapping.Acara.value : "Sertifikat";
        histDetail = `${result.count} sertifikat`;
      } else {
        const m = s.meta;
        const fields = type === "mom" ? {
          "Nama organisasi (kop)": s.tpl.mode === "builtin" ? m.org : "",
          "Alamat organisasi": s.tpl.mode === "builtin" ? m.orgAddr : "",
          "Judul rapat": m.judul, "Hari, tanggal": fmtDate(m.tanggal), "Waktu mulai": fmtTime(m.waktu),
          "Tempat": m.tempat.trim(), "Jenis rapat": m.tempatJenis.toLowerCase(), "Pimpinan rapat": m.pimpinan, "Notulis": m.notulis,
          ...pesertaFields(m),
        } : {
          "Jenis surat": s.jenis, "Nama organisasi (kop)": s.tpl.mode === "builtin" ? m.org : "", "Alamat & kontak organisasi": s.tpl.mode === "builtin" ? m.orgAddr : "",
          "Nomor": m.nomor, "Tanggal surat": fmtDate(m.tanggal, false), "Kota surat": m.kota, "Lampiran": m.lampiran, "Sifat": m.sifat,
          "Perihal": m.perihal, "Kepada Yth.": m.kepada, "Nama penandatangan": m.ttdNama, "Jabatan penandatangan": m.ttdJabatan,
        };
        const source = type === "mom" ? plain(s.src) : s.isi.trim() ? { kind: "text", text: s.isi } : null;
        if (!source) throw new Error(type === "mom" ? "Masukkan catatan rapat mentah." : "Tulis isi pokok surat (poin singkat saja).");
        const r = await post("/api/generate", { docType: type, template, source, fields, options: { style: s.style, instructions: s.instructions } });
        result = r;
        histTitle = r.title || doc.short;
      }
      if (id !== runId.current) return;

      // simpan template upload / tambah hitungan pakai
      if (s.tpl.mode === "upload" && s.tpl.remember) {
        const t = s.tpl, info = t.info || {};
        const input = t.input.kind === "link" && info.fileBase64 ? { kind: "file", name: "Template Google Docs.docx", base64: info.fileBase64 } : plain(t.input);
        const sv = { input, name: t.input.kind === "file" ? t.input.name : t.input.url, detected: info.detected || [], placeholders: info.placeholders, savedAt: Date.now(), uses: 1 };
        if (saveTemplate(type, sv)) { setSaved(sv); setTpl({ mode: "saved", input: null, info: null }); }
      } else if (s.tpl.mode === "saved" && saved) {
        const sv = { ...saved, uses: (saved.uses || 0) + 1 };
        saveTemplate(type, sv); setSaved(sv);
      }
      pushHistory({ type, title: histTitle, detail: histDetail });
      setStepIdx(steps.length);
      set({ status: "done", result });
      setToast(type === "cert" ? `${result.count} sertifikat siap diunduh` : `${doc.short} siap diunduh`);
      setTimeout(() => setToast(""), 2800);
    } catch (e) {
      if (id === runId.current) set({ status: "error", error: e.message || "Terjadi kesalahan." });
    } finally { clearInterval(timer); }
  }

  useEffect(() => {
    const onKey = (e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); run(); } };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });

  // ---- aksi hasil ----
  const r = s.result;
  function download() {
    if (!r) return;
    if (type === "cert") return downloadBlob(r.blob, r.fileName);
    downloadBlob(new Blob([b64ToBytes(r.docxBase64)], { type: DOCX_MIME }), r.fileName);
  }
  function print() {
    document.body.dataset.print = type === "cert" ? "cert" : "doc";
    window.print();
    setTimeout(() => delete document.body.dataset.print, 500);
  }
  async function copy() {
    if (!r?.text) return;
    await navigator.clipboard.writeText(r.text);
    setCopied(true); setTimeout(() => setCopied(false), 1500);
  }

  const tplPicker = <TemplatePicker type={type} t={s.tpl} set={setTpl} saved={saved}
    onForget={() => { removeTemplate(type); setSaved(null); setTpl({ mode: "builtin" }); }} />;
  const runLabel = type === "mom" ? "Rapihin Notulen!" : type === "surat" ? "Rapihin Surat!" : s.table ? `Buat ${s.table.total} Sertifikat!` : "Buat Sertifikat!";
  const certBuiltin = type === "cert" && s.tpl.mode === "builtin";
  const total = s.table?.total || 0;
  const idx = Math.min(s.idx || 0, Math.max(0, total - 1));
  const status = s.status;
  const showCertPreview = type === "cert" && total > 0 && status !== "loading" && status !== "error";
  const canAct = status === "done";
  const badge = status === "done" ? ["ok", "Siap diunduh"] : status === "loading" ? ["", "Memproses…"] : status === "error" ? ["bad", "Gagal"] : showCertPreview ? ["", "Pratinjau langsung"] : ["", "Belum dibuat"];

  return (
    <section className={`view t-${type}`} id="ws">
      <div className="wsbar">
        <button className="back" onClick={() => go("menu")} title="Kembali ke menu" aria-label="Kembali ke menu"><Icon name="i-back" /></button>
        <div className="dicon"><Icon name={doc.icon} /></div>
        <div className="ttl"><small>Dokumen baru</small><b>{doc.title}</b></div>
        <div className="prog"><span>{filled} dari {checks.length} terisi</span><span className="track"><i style={{ width: `${(filled / checks.length) * 100}%` }} /></span></div>
        <ThemeToggle style={{ marginLeft: 12 }} />
      </div>

      <div className="ws">
        <aside className="side">
          <div className="form" key={type}>
            {type === "mom" && <MomForm s={s} set={set} tplPicker={tplPicker} />}
            {type === "surat" && <SuratForm s={s} set={set} tplPicker={tplPicker} />}
            {type === "cert" && <CertForm s={s} set={set} tplPicker={tplPicker} placeholders={placeholders} onLoadData={loadData} />}
          </div>
          <button className="run" onClick={run} disabled={status === "loading"}>
            {status === "loading" ? <><span className="spin" />Memproses…</> : <><span>{runLabel}</span><span className="kbd">⌘ ↵</span></>}
          </button>
        </aside>

        <div className={`stage-wrap ${canAct ? "done-on" : ""}`}>
          <div className="sbar">
            <h2>Pratinjau <span className={`badge ${badge[0]}`}>{badge[1]}</span></h2>
            <div className="acts">
              <button className="btn grad" onClick={download}><Icon name="i-dl" />{type === "cert" ? (s.output === "merged" ? "Unduh .docx" : `Unduh ZIP (${r?.count ?? total})`) : "Unduh .docx"}</button>
              {(type !== "cert" || certBuiltin) && <button className="btn" onClick={print}><Icon name="i-print" />Cetak / PDF</button>}
              {type !== "cert" && <button className="btn" onClick={copy}><Icon name="i-copy" />{copied ? "Tersalin ✓" : "Salin"}</button>}
            </div>
          </div>

          <div className="stage">
            {status === "loading" && (
              <div className="load"><div className="orb" />
                <ul className="steps">{STEPS[type].map((x, j) => <li key={x} className={j < stepIdx ? "ok" : j === stepIdx ? "run-s" : ""}><span className="d" />{x}</li>)}</ul>
                {type !== "cert" && <p className="hint center">Biasanya 30–60 detik.</p>}
              </div>
            )}
            {status === "error" && (
              <div className="empty"><div className="ghost bad"><Icon name="i-x" /></div><h3>Belum berhasil</h3><p>{s.error}</p>
                <button className="btn" onClick={run}>Coba lagi</button></div>
            )}
            {status === "done" && type !== "cert" && r && (
              <div className="p-done">
                {r.notes?.length > 0 && <div className="notes"><span>⚠️</span><div><b>Perlu dicek sebelum dibagikan</b><ul>{r.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></div></div>}
                {r.usingDefault && <div className="notes info"><span>ℹ️</span><div>Template berupa PDF/teks: susunan, judul, tabel, dan perataan ditiru semirip mungkin, tetapi font dan warna tidak bisa disalin persis dari PDF. Untuk hasil identik, unggah template versi Word (.docx).</div></div>}
                {r.docxBase64 ? <DocxView base64={r.docxBase64} fallback={<Paper blocks={r.preview} />} /> : <Paper blocks={r.preview} />}
                <p className="hint center">Pratinjau dari file .docx hasil. Tampilan di Word bisa sedikit berbeda (font yang tidak terpasang di browser diganti).</p>
              </div>
            )}
            {showCertPreview && (
              <div className="p-done">
                {certBuiltin ? <CertBuiltin v={certValues(s, placeholders, idx)} />
                  : <CertCard v={certValues(s, placeholders, idx)} placeholders={placeholders} fileName={`${fillName(s.namePattern, certValues(s, placeholders, idx))}.docx`} />}
                <div className="pager">
                  <button onClick={() => set({ idx: (idx - 1 + total) % total })} aria-label="Sebelumnya">‹</button>
                  <span>Penerima {idx + 1} dari {total}</span>
                  <button onClick={() => set({ idx: (idx + 1) % total })} aria-label="Berikutnya">›</button>
                </div>
              </div>
            )}
            {(status === "empty" || !status) && !showCertPreview && (
              <div className="empty">
                <div className="ghost"><div className="dicon"><Icon name={doc.icon} /></div></div>
                <h3>{type === "cert" ? "Pratinjau sertifikat muncul di sini" : `${doc.short} Anda akan muncul di sini`}</h3>
                <p>{type === "cert" ? "Masukkan data penerima. Setiap sertifikat bisa dilihat satu per satu sebelum diunduh."
                  : type === "surat" ? "Isi poin singkat di kiri, lalu tekan tombol di bawah. Kami susun jadi surat resmi."
                  : "Tempel catatan rapat di kiri, lalu tekan tombol di bawah."}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* semua sertifikat bawaan untuk dicetak / disimpan sebagai PDF */}
      {certBuiltin && status === "done" && s.table?.rows?.length > 0 && (
        <div className="print-certs" aria-hidden="true">
          {s.table.rows.map((_, i) => <CertBuiltin key={i} v={certValues(s, placeholders, i)} className="print-page" />)}
        </div>
      )}
      <div className={`toast ${toast ? "show" : ""}`} role="status"><span className="ok-i">✓</span><span>{toast}</span></div>
    </section>
  );
}
