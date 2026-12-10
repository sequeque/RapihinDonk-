"use client";
import { useEffect, useRef, useState } from "react";

function Inline({ text }) {
  // **tebal** + tab (label ⇥ isi)
  const segs = String(text || "").split("**");
  const out = [];
  segs.forEach((s, i) => {
    s.split("\t").forEach((p, j, arr) => {
      const key = `${i}-${j}`;
      const node = i % 2 ? <strong key={key}>{p}</strong> : <span key={key}>{p}</span>;
      out.push(j < arr.length - 1 ? <span key={key + "t"} className="tabcell">{node}</span> : node);
    });
  });
  return <>{out}</>;
}

/** Pratinjau perkiraan dari blok hasil (.docx aslinya memakai format template). */
export function Paper({ blocks }) {
  return (
    <div className="paper doc-preview print-doc">
      {blocks.map((b, i) => {
        if (b.type === "table") {
          const h = b.header ?? 1;
          return (
            <table key={i}><tbody>
              {b.rows.map((r, ri) => (
                <tr key={ri} className={ri < h ? "th" : ""}>
                  {r.map((c, ci) => <td key={ci}>{String(c).split("\n").map((l, li) => <div key={li}><Inline text={l} /></div>)}</td>)}
                </tr>
              ))}
            </tbody></table>
          );
        }
        if (b.image) return <div key={i} className="img-ph">[logo / gambar dari template]</div>;
        const isHeading = /heading|judul|title/i.test(b.style || "");
        const style = {
          textAlign: ["center", "right", "justify"].includes(b.align) ? b.align : undefined,
          fontWeight: b.bold || isHeading ? 700 : undefined,
          fontSize: b.size ? `${Math.min(b.size, 22) / 11}em` : isHeading ? "1.15em" : undefined,
        };
        if (!b.text) return <p key={i} style={style}>&nbsp;</p>;
        return <p key={i} style={style} className={b.list ? "li" : ""}><Inline text={b.text} /></p>;
      })}
    </div>
  );
}

/** Pratinjau sertifikat bawaan (sama dengan template .docx bawaan). */
export function CertBuiltin({ v, className = "" }) {
  const g = (k) => v?.[k] || `{{${k}}}`;
  return (
    <div className={`cert ${className}`}>
      <div className="cin">
        <span className="no">No. {g("Nomor")}</span>
        <div className="ttl">SERTIFIKAT</div>
        <div className="st">PENGHARGAAN</div>
        <div className="gv">Diberikan kepada</div>
        <div className="nm">{g("Nama")}</div>
        <div className="ds">atas partisipasinya sebagai {g("Peran")} dalam {g("Acara")} yang diselenggarakan pada {g("Tanggal")} di {g("Tempat")}.</div>
        <div className="sg1">{g("Tempat")}, {g("Tanggal")}<br />{g("Jabatan")}<div className="ln">{g("Penandatangan")}</div></div>
      </div>
    </div>
  );
}

/** Pratinjau isian untuk template sertifikat milik pengguna. */
export function CertCard({ v, placeholders, fileName }) {
  return (
    <div className="cert-card">
      <div className="cc-h"><span className="fi"><b>DOCX</b></span><div><strong>{fileName}</strong><small>Desain & format mengikuti template Anda</small></div></div>
      <dl>
        {placeholders.map((p) => <div key={p}><dt><code>{`{{${p}}}`}</code></dt><dd>{v[p] || <em>kosong</em>}</dd></div>)}
      </dl>
    </div>
  );
}

/**
 * Pratinjau dari file .docx yang sebenarnya (tab, penomoran otomatis, kop, logo, tabel
 * tampil seperti di Word). Bila gagal, kembali ke pratinjau perkiraan.
 */
export function DocxView({ base64, fallback }) {
  const ref = useRef(null);
  const [state, setState] = useState("loading");
  const fit = () => {
    const box = ref.current, page = box?.querySelector("section");
    if (!box || !page) return;
    box.style.zoom = "";
    const z = Math.min(1, (box.clientWidth - 4) / page.offsetWidth);
    if (z < 1) box.style.zoom = String(z);
  };
  useEffect(() => {
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const { renderAsync } = await import("../lib/vendor/docx-preview.mjs");
        const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        if (!live || !ref.current) return;
        ref.current.innerHTML = "";
        await renderAsync(bytes, ref.current, undefined, {
          className: "dx", inWrapper: true, breakPages: true, ignoreLastRenderedPageBreak: true,
          renderHeaders: true, renderFooters: true, useBase64URL: true, experimental: true,
        });
        // docx-preview menghitung tab 500 ms setelah render; zoom diterapkan sesudahnya
        await new Promise((r) => setTimeout(r, 650));
        if (live) { setState("ok"); fit(); }
      } catch (e) {
        console.error(e);
        if (live) setState("fail");
      }
    })();
    return () => { live = false; };
  }, [base64]);
  if (state === "fail") return fallback;
  return <div className={`docx-view print-doc ${state}`} ref={ref} />;
}
