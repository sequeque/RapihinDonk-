"use client";
import { useEffect, useRef, useState } from "react";
import { Chips, Icon, Seg } from "./ui";
import { MAX_MB, plain, post, readFileB64 } from "./client";

export const STYLES = [["baku", "Baku (PUEBI)"], ["ringkas", "Ringkas"], ["lengkap", "Lengkap"], ["semiformal", "Semi-formal"], ["english", "English"]];

export function Section({ n, done, title, meta, children }) {
  return (
    <div className="sec">
      <div className="sh"><span className={`sn ${done ? "done" : ""}`}>{done ? "✓" : n}</span><h3>{title}</h3>{meta && <span className="meta">{meta}</span>}</div>
      <div className="sb">{children}</div>
    </div>
  );
}

export function Field({ label, opt, full, children }) {
  return <label className={`f ${full ? "full" : ""}`}><span>{label}{opt && <span className="opt"> (opsional)</span>}</span>{children}</label>;
}

function FileDrop({ accept, file, onFile, hint }) {
  const ref = useRef(null);
  const [over, setOver] = useState(false);
  return (
    <div className={`drop ${over ? "over" : ""} ${file ? "has" : ""}`} role="button" tabIndex={0}
      onClick={() => ref.current?.click()} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && ref.current?.click()}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f) onFile(f); }}>
      <input ref={ref} type="file" accept={accept} hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
      <Icon name="i-upload" className="up" />
      {file ? <><strong>{file.name}</strong><span>{(file.size / 1024).toFixed(0)} KB · klik untuk ganti</span></>
            : <><strong>Klik atau seret file ke sini</strong><span>{hint}</span></>}
    </div>
  );
}

/** Input berkas / link / teks. value: {kind:'file'|'link'|'text', ...} */
export function SourceInput({ modes, mode, setMode, value, setValue, accept, hint, linkHint, placeholder, rows }) {
  const labels = { text: "Tempel teks", file: "Upload file", link: modes.includes("sheet") ? "Google Sheets" : "Google Docs", sheet: "Google Sheets" };
  const m = mode === "sheet" ? "link" : mode;
  return (
    <>
      {modes.length > 1 && <Seg value={mode} onChange={(x) => { setMode(x); setValue(null); }} items={modes.map((k) => [k, labels[k]])} style={{ marginBottom: 10 }} />}
      {m === "file" && (
        <FileDrop accept={accept} hint={hint} file={value?.file}
          onFile={async (f) => {
            if (f.size > MAX_MB * 1024 * 1024) { alert(`Ukuran maksimal ${MAX_MB} MB.`); return; }
            setValue({ kind: "file", name: f.name, base64: await readFileB64(f), file: f });
          }} />
      )}
      {m === "link" && (
        <>
          <input className="inp" type="url" placeholder={linkHint || "https://docs.google.com/document/d/…"}
            value={value?.url || ""} onChange={(e) => setValue(e.target.value ? { kind: "link", url: e.target.value } : null)} />
          <div className="hint"><span>Atur berbagi ke <b>“Siapa saja yang memiliki link — Viewer”</b>.</span></div>
        </>
      )}
      {m === "text" && (
        <textarea className="inp" rows={rows} placeholder={placeholder} value={value?.text || ""}
          onChange={(e) => setValue(e.target.value ? { kind: "text", text: e.target.value } : null)} />
      )}
    </>
  );
}

const BUILTIN_DESC = {
  mom: { name: "Notulen standar", detail: ["Kop organisasi", "Identitas rapat", "Tabel tindak lanjut", "Tanda tangan"] },
  surat: { name: "Surat dinas standar", detail: ["Kop & garis", "Nomor · Sifat · Perihal", "Rincian acara", "Tanda tangan"] },
  cert: { name: "Sertifikat landscape bingkai emas", detail: ["A4 landscape", "Bingkai emas", "8 penanda siap pakai"] },
};

/**
 * Pilih template: bawaan / tersimpan / milik sendiri.
 * t: {mode, upMode, input, info, remember}
 */
export function TemplatePicker({ type, t, set, saved, onForget }) {
  const isCert = type === "cert";
  const bi = BUILTIN_DESC[type];
  // analisis template yang di-upload
  useEffect(() => {
    if (t.mode !== "upload") return;
    const input = t.input;
    if (!input || (input.kind === "link" && !/^https?:\/\/\S+\.\S+/.test(input.url))) { if (t.info) set({ info: null }); return; }
    let live = true;
    set({ info: { loading: true } });
    const timer = setTimeout(async () => {
      try {
        const info = await post("/api/analyze", { template: plain(input), docType: type });
        if (live) set({ info: { ok: true, ...info } });
      } catch (e) { if (live) set({ info: { ok: false, error: e.message } }); }
    }, input.kind === "link" ? 700 : 0);
    return () => { live = false; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t.mode, t.input]);

  const opt = (mode, title, sub, extra) => (
    <label className={`topt ${t.mode === mode ? "on" : ""}`}>
      <input type="radio" name={`tpl-${type}`} checked={t.mode === mode} onChange={() => set({ mode })} />
      <span className="radio" />
      <div className="t"><strong>{title}</strong><small>{sub}</small></div>
      {extra}
    </label>
  );

  return (
    <div className="tpicker">
      {saved && opt("saved", "Template tersimpan", `${saved.name}${saved.uses ? ` · dipakai ${saved.uses}×` : ""}`,
        <button type="button" className="lnk danger" onClick={(e) => { e.preventDefault(); onForget(); }}>Hapus</button>)}
      {opt("builtin", "Template bawaan", `${bi.name} · cocok kalau belum punya template`, <span className="mini-badge">Siap pakai</span>)}
      {opt("upload", "Pakai template sendiri", isCert ? "File Word (.docx) dengan penanda seperti {{Nama}}" : "Word (.docx) paling akurat · PDF / teks juga bisa")}

      {t.mode === "builtin" && <div className="det">{bi.detail.map((d) => <span key={d}>✓ {d}</span>)}</div>}
      {t.mode === "saved" && saved?.detected?.length > 0 && <div className="det">{saved.detected.map((d) => <span key={d}>✓ {d}</span>)}</div>}
      {t.mode === "upload" && (
        <div className="upbox">
          <SourceInput modes={["file", "link"]} mode={t.upMode} setMode={(upMode) => set({ upMode })} value={t.input} setValue={(input) => set({ input })}
            accept={isCert ? ".docx" : ".docx,.pdf,.txt,.md"} hint={isCert ? "Word (.docx) dengan penanda {{…}}" : "Word (.docx) paling akurat · PDF / teks juga bisa"} />
          {t.info?.loading && <p className="hint">Membaca template…</p>}
          {t.info && !t.info.loading && (t.info.ok
            ? <div className="det">{(isCert ? t.info.detected : t.info.detected || []).map((d) => isCert ? <code key={d}>{d}</code> : <span key={d}>✓ {d}</span>)}</div>
            : <p className="err">{t.info.error}</p>)}
          {t.info?.ok && <p className="hint">{t.info.summary}</p>}
          {isCert && !t.input && <p className="hint">Tulis penanda seperti <code>{"{{Nama}}"}</code>, <code>{"{{Nomor}}"}</code> di file Word Anda pada posisi yang mau diisi.</p>}
          <label className="check"><input type="checkbox" checked={t.remember} onChange={(e) => set({ remember: e.target.checked })} /> Simpan sebagai template tetap di browser ini</label>
        </div>
      )}
    </div>
  );
}

/** Input nama berbentuk chip (Enter / koma untuk menambah). */
function NameChips({ names, onChange }) {
  const [p, setP] = useState("");
  const add = (v) => {
    const list = v.split(",").map((x) => x.trim()).filter((x) => x && !names.includes(x));
    if (list.length) onChange([...names, ...list]);
    setP("");
  };
  return (
    <div className="chipsin">
      {names.map((x) => (
        <span key={x} className="pc"><i>{x[0]?.toUpperCase()}</i>{x}
          <button type="button" aria-label={`Hapus ${x}`} onClick={() => onChange(names.filter((y) => y !== x))}><Icon name="i-x" /></button></span>
      ))}
      <input value={p} placeholder="+ ketik nama, Enter" onChange={(e) => { if (e.target.value.endsWith(",")) add(e.target.value); else setP(e.target.value); }}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(p); } if (e.key === "Backspace" && !p && names.length) onChange(names.slice(0, -1)); }}
        onBlur={() => p && add(p)} onPaste={(e) => { const t = e.clipboardData.getData("text"); if (/[,\n]/.test(t)) { e.preventDefault(); add(t.replace(/\n/g, ",")); } }} />
    </div>
  );
}

// ---------- Notulen ----------
export function MomForm({ s, set, tplPicker }) {
  const m = s.meta;
  const setMeta = (patch) => set({ meta: { ...m, ...patch } });
  const ext = m.eksternal;
  const setExt = (i, patch) => setMeta({ eksternal: ext.map((g, k) => (k === i ? { ...g, ...patch } : g)) });
  const nPeserta = m.internal.length + ext.reduce((n, g) => n + g.names.length, 0);
  return (
    <>
      <Section n={1} done title="Template" meta={s.tpl.mode === "saved" ? "tersimpan di browser" : undefined}>{tplPicker}</Section>
      <Section n={2} done={!!(m.judul || m.tanggal || nPeserta)} title="Detail rapat" meta="opsional, dilengkapi AI dari catatan">
        <div className="fg">
          {s.tpl.mode === "builtin" && <>
            <Field label="Nama organisasi (kop)" opt><input className="inp" value={m.org} onChange={(e) => setMeta({ org: e.target.value })} placeholder="PT / instansi / komunitas" /></Field>
            <Field label="Alamat organisasi" opt><input className="inp" value={m.orgAddr} onChange={(e) => setMeta({ orgAddr: e.target.value })} placeholder="Jl. …, Kota" /></Field>
          </>}
          <Field label="Judul rapat" full><input className="inp" value={m.judul} onChange={(e) => setMeta({ judul: e.target.value })} placeholder="mis. Rapat Koordinasi Mingguan" /></Field>
          <Field label="Tanggal"><span className="in-ic"><Icon name="i-cal" /><input className="inp" type="date" value={m.tanggal} onChange={(e) => setMeta({ tanggal: e.target.value })} /></span></Field>
          <Field label="Waktu"><span className="in-ic"><Icon name="i-clock" /><input className="inp" value={m.waktu} onChange={(e) => setMeta({ waktu: e.target.value })} placeholder="mis. 10.00 – 11.30 WIB" /></span></Field>
          <div className="f full"><span>Tempat</span>
            <Seg value={m.tempatJenis} onChange={(v) => setMeta({ tempatJenis: v === m.tempatJenis ? "" : v })} items={[["Luring", "Luring"], ["Daring", "Daring"], ["Hybrid", "Hybrid"]]} />
            <input className="inp" value={m.tempat} onChange={(e) => setMeta({ tempat: e.target.value })} placeholder={m.tempatJenis === "Luring" ? "Ruang rapat / alamat" : "Zoom / Google Meet / …"} />
          </div>
          <Field label="Pimpinan rapat"><input className="inp" value={m.pimpinan} onChange={(e) => setMeta({ pimpinan: e.target.value })} /></Field>
          <Field label="Notulis"><input className="inp" value={m.notulis} onChange={(e) => setMeta({ notulis: e.target.value })} /></Field>
          <div className="f full pgroup"><span>Peserta internal</span>
            <input className="inp" value={m.internalOrg} onChange={(e) => setMeta({ internalOrg: e.target.value })}
              placeholder={m.org ? `Nama kantor (mis. ${m.org})` : "Nama kantor / unit penyelenggara, mis. PT Sinar Abadi"} />
            <NameChips names={m.internal} onChange={(internal) => setMeta({ internal })} />
          </div>
          {ext.map((g, i) => (
            <div className="f full pgroup" key={i}><span>Peserta eksternal{ext.length > 1 ? ` ${i + 1}` : ""}
              {ext.length > 1 && <button type="button" className="lnk" onClick={() => setMeta({ eksternal: ext.filter((_, k) => k !== i) })}>hapus</button>}</span>
              <input className="inp" value={g.org} onChange={(e) => setExt(i, { org: e.target.value })} placeholder="Nama instansi tamu, mis. PT Mitra Bangun / Dinas …" />
              <NameChips names={g.names} onChange={(names) => setExt(i, { names })} />
            </div>
          ))}
          <div className="f full"><button type="button" className="addgrp" onClick={() => setMeta({ eksternal: [...ext, { org: "", names: [] }] })}>
            + Tambah pihak eksternal lain</button>
            <p className="hint" style={{ marginTop: 6 }}>Boleh dikosongkan: AI akan mencoba membagi peserta dari catatan.</p></div>
        </div>
      </Section>
      <Section n={3} done={!!s.src} title="Catatan rapat mentah">
        <SourceInput modes={["text", "file", "link"]} mode={s.srcMode} setMode={(srcMode) => set({ srcMode })} value={s.src} setValue={(src) => set({ src })}
          accept=".docx,.pdf,.txt,.md" hint="Word, PDF, atau teks" rows={8}
          placeholder={"Tempel catatan rapat di sini…\n\ncontoh: bahas budget q1, eko revisi anggaran max jumat…"} />
        <div className="hint"><span>Singkatan &amp; typo dirapikan otomatis</span>{s.src?.text && <span>{s.src.text.length} karakter</span>}</div>
      </Section>
      <Section n={4} done title="Gaya penulisan">
        <Chips value={s.style} onChange={(style) => set({ style })} items={STYLES} />
        <input className="inp" style={{ marginTop: 10 }} value={s.instructions} onChange={(e) => set({ instructions: e.target.value })} placeholder="Instruksi tambahan (opsional), mis. kota tanda tangan: Bandung" />
      </Section>
    </>
  );
}

// ---------- Surat ----------
export const JENIS_SURAT = ["Undangan", "Pemberitahuan", "Permohonan", "Keterangan", "Tugas", "Edaran"];
export function SuratForm({ s, set, tplPicker }) {
  const m = s.meta;
  const setMeta = (patch) => set({ meta: { ...m, ...patch } });
  return (
    <>
      <Section n={1} done title="Jenis surat"><Chips value={s.jenis} onChange={(jenis) => set({ jenis })} items={JENIS_SURAT.map((j) => [j, j])} /></Section>
      <Section n={2} done title="Kop & template">{tplPicker}
        {s.tpl.mode === "builtin" && <div className="fg" style={{ marginTop: 12 }}>
          <Field label="Nama organisasi (kop)"><input className="inp" value={m.org} onChange={(e) => setMeta({ org: e.target.value })} placeholder="PT / instansi / komunitas" /></Field>
          <Field label="Alamat & kontak" opt><input className="inp" value={m.orgAddr} onChange={(e) => setMeta({ orgAddr: e.target.value })} placeholder="Jl. …, Kota · Telp" /></Field>
        </div>}
      </Section>
      <Section n={3} done={!!(m.nomor || m.perihal)} title="Identitas surat">
        <div className="fg">
          <Field label="Nomor surat"><input className="inp mono" value={m.nomor} onChange={(e) => setMeta({ nomor: e.target.value })} placeholder="001/ORG/XII/2026" /></Field>
          <Field label="Tanggal"><span className="in-ic"><Icon name="i-cal" /><input className="inp" type="date" value={m.tanggal} onChange={(e) => setMeta({ tanggal: e.target.value })} /></span></Field>
          <Field label="Lampiran"><input className="inp" value={m.lampiran} onChange={(e) => setMeta({ lampiran: e.target.value })} placeholder="-" /></Field>
          <Field label="Sifat"><select className="inp" value={m.sifat} onChange={(e) => setMeta({ sifat: e.target.value })}><option>Biasa</option><option>Penting</option><option>Segera</option><option>Rahasia</option></select></Field>
          <Field label="Perihal" full><input className="inp" value={m.perihal} onChange={(e) => setMeta({ perihal: e.target.value })} placeholder={`mis. ${s.jenis} Rapat Kerja Tahunan`} /></Field>
          <Field label="Kepada Yth." full><input className="inp" value={m.kepada} onChange={(e) => setMeta({ kepada: e.target.value })} placeholder="Nama / jabatan / instansi tujuan" /></Field>
        </div>
      </Section>
      <Section n={4} done={!!s.isi.trim()} title="Isi pokok" meta="poin singkat saja">
        <textarea className="inp" rows={6} value={s.isi} onChange={(e) => set({ isi: e.target.value })}
          placeholder={"- raker tahunan 2027\n- kamis 18 des, 08.30 - selesai\n- tempat: …\n- konfirmasi ke sekretariat max 12 des"} />
      </Section>
      <Section n={5} done={!!s.meta.ttdNama} title="Penandatangan">
        <div className="fg">
          <Field label="Nama"><input className="inp" value={m.ttdNama} onChange={(e) => setMeta({ ttdNama: e.target.value })} /></Field>
          <Field label="Jabatan"><input className="inp" value={m.ttdJabatan} onChange={(e) => setMeta({ ttdJabatan: e.target.value })} /></Field>
          <Field label="Kota surat" opt><input className="inp" value={m.kota} onChange={(e) => setMeta({ kota: e.target.value })} placeholder="mis. Bandung" /></Field>
          <div className="f"><span>Gaya bahasa</span><select className="inp" value={s.style} onChange={(e) => set({ style: e.target.value })}>{STYLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
        </div>
      </Section>
    </>
  );
}

// ---------- Sertifikat ----------
export function CertForm({ s, set, tplPicker, placeholders, onLoadData }) {
  const d = s.data;
  const cols = s.table?.columns || [];
  const setMap = (ph, patch) => set({ mapping: { ...s.mapping, [ph]: { ...s.mapping[ph], ...patch, auto: false } } });
  return (
    <>
      <Section n={1} done title="Desain sertifikat">{tplPicker}</Section>
      <Section n={2} done={!!s.table} title="Data penerima" meta={s.table ? `${s.table.total} baris` : undefined}>
        <Seg value={d.mode} onChange={(mode) => set({ data: { mode, input: null, manual: d.manual }, table: null, dataError: "" })}
          items={[["link", "Google Sheets"], ["file", "Excel / CSV"], ["manual", "Ketik manual"]]} style={{ marginBottom: 10 }} />
        {d.mode === "link" && <>
          <div className="row">
            <input className="inp" type="url" placeholder="https://docs.google.com/spreadsheets/d/…" value={d.input?.url || ""}
              onChange={(e) => set({ data: { ...d, input: e.target.value ? { kind: "link", url: e.target.value } : null } })} />
            <button type="button" className="btn" disabled={!d.input || s.dataLoading} onClick={() => onLoadData(d.input)}>{s.dataLoading ? "Memuat…" : "Muat"}</button>
          </div>
          <div className="hint"><span>Baris pertama = judul kolom. Atur berbagi ke “Siapa saja yang memiliki link”.</span></div>
        </>}
        {d.mode === "file" && (
          <SourceInput modes={["file"]} mode="file" setMode={() => {}} value={d.input} accept=".xlsx,.csv,.txt" hint="Excel (.xlsx) atau CSV · baris pertama = judul kolom"
            setValue={(input) => { set({ data: { ...d, input } }); if (input) onLoadData(plain(input)); }} />
        )}
        {d.mode === "manual" && <>
          <textarea className="inp" rows={6} value={d.manual} onChange={(e) => set({ data: { ...d, manual: e.target.value } })}
            placeholder={"Satu penerima per baris. Tambah peran setelah koma:\nAulia Rahmawati, Peserta\nBima Prasetyo, Pemateri"} />
          <div className="hint"><span>Format: Nama, Peran (peran opsional)</span></div>
        </>}
        {s.dataError && <p className="err">{s.dataError}</p>}
        {s.table && (
          <div className="dwrap"><table className="dtable">
            <thead><tr><th>#</th>{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>
              {s.table.rows.slice(0, 3).map((r, i) => <tr key={i}><td>{i + 1}</td>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}
              {s.table.total > 3 && <tr><td colSpan={cols.length + 1} className="more">+ {s.table.total - 3} baris lainnya</td></tr>}
            </tbody>
          </table></div>
        )}
      </Section>
      <Section n={3} done={placeholders.length > 0 && placeholders.every((p) => mapReady(s.mapping[p]))} title="Isi setiap penanda" meta="otomatis dicocokkan">
        {placeholders.length === 0 && <p className="hint">Pilih atau upload template dulu.</p>}
        <div className="map">
          {placeholders.map((ph) => {
            const mp = s.mapping[ph] || { type: "fixed", value: "" };
            const sel = mp.type === "column" ? `col:${mp.value}` : mp.type;
            return (
              <div className="mrow" key={ph}>
                <code>{`{{${ph}}}`}</code><span className="ar">→</span>
                <div className="mctl">
                  <select className="inp" value={sel} onChange={(e) => {
                    const v = e.target.value;
                    if (v.startsWith("col:")) setMap(ph, { type: "column", value: v.slice(4) });
                    else if (v === "auto") setMap(ph, { type: "auto", value: mp.type === "auto" ? mp.value : "{nnn}" });
                    else setMap(ph, { type: "fixed", value: mp.type === "fixed" ? mp.value : "" });
                  }}>
                    {cols.map((c) => <option key={c} value={`col:${c}`}>Kolom: {c}</option>)}
                    <option value="fixed">Isi sama untuk semua</option>
                    <option value="auto">Nomor urut otomatis</option>
                  </select>
                  {mp.type === "fixed" && <input className="inp" value={mp.value} onChange={(e) => setMap(ph, { value: e.target.value })} placeholder={`Isi ${ph}`} />}
                  {mp.type === "auto" && <input className="inp mono" value={mp.value} onChange={(e) => setMap(ph, { value: e.target.value })} title="{n} = 1, 2, 3 · {nnn} = 001, 002, 003" />}
                </div>
              </div>
            );
          })}
        </div>
        {placeholders.some((p) => s.mapping[p]?.type === "auto") && <div className="hint"><span><code>{"{nnn}"}</code> = 001, 002, … · <code>{"{n}"}</code> = 1, 2, …</span></div>}
      </Section>
      <Section n={4} done title="Hasil unduhan">
        <Seg value={s.output} onChange={(output) => set({ output })} items={[["files", "ZIP, 1 file per orang"], ["merged", "1 file Word gabungan"]]} />
        {s.output === "files" && <Field label="Nama file" full><input className="inp mono" value={s.namePattern} onChange={(e) => set({ namePattern: e.target.value })} /></Field>}
        <div className="hint"><span>{s.output === "merged" ? "Satu .docx, satu halaman per penerima. Praktis untuk dicetak." : "Setiap penerima mendapat file .docx sendiri, dikemas dalam ZIP."}</span></div>
      </Section>
    </>
  );
}

export const mapReady = (mp) => !!mp && (mp.type === "column" ? !!mp.value : String(mp.value || "").trim() !== "");
