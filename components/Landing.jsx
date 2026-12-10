"use client";
import { useEffect, useRef, useState } from "react";
import { Icon, Logo, ThemeToggle } from "./ui";

const MODES = [
  { n: "Baku (PUEBI)", t: "Eko menyampaikan adanya selisih sekitar Rp40.000.000 pada pos perjalanan dinas. Pimpinan rapat meminta agar anggaran direvisi paling lambat hari Jumat.", m: ["4 singkatan diperbaiki", "Ejaan PUEBI", "Kalimat efektif"] },
  { n: "Ringkas", t: "Selisih ±Rp40 juta di pos perjalanan dinas; Eko merevisi anggaran paling lambat Jumat.", m: ["−45% kata", "Poin utama saja"] },
  { n: "Lengkap", t: "Dalam pembahasan anggaran, Eko melaporkan temuan selisih sekitar Rp40.000.000 pada pos perjalanan dinas kuartal I. Menanggapi hal tersebut, Dewi selaku pimpinan rapat meminta Eko merevisi anggaran dan menyerahkannya paling lambat hari Jumat.", m: ["Konteks dipertahankan", "Peran peserta jelas"] },
  { n: "Semi-formal", t: "Eko menemukan selisih sekitar Rp40 juta di pos perjalanan dinas. Bu Dewi minta anggarannya direvisi paling lambat Jumat ini, ya.", m: ["Nada ramah", "Tetap sopan"] },
  { n: "English", t: "Eko reported a discrepancy of approximately IDR 40 million in the travel budget. Dewi asked for the budget to be revised by Friday.", m: ["Diterjemahkan", "Istilah bisnis"] },
];

function ModeDemo() {
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);
  const [shown, setShown] = useState(0);
  const [sw, setSw] = useState(false);
  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(() => setI((x) => (x + 1) % MODES.length), 3600);
    return () => clearTimeout(t);
  }, [i, auto]);
  useEffect(() => {
    if (i === shown) return;
    setSw(true);
    const t = setTimeout(() => { setShown(i); setSw(false); }, 220);
    return () => clearTimeout(t);
  }, [i, shown]);
  const m = MODES[shown];
  return (
    <>
      <div className="modes">
        {MODES.map((x, j) => (
          <button key={x.n} type="button" className={`${j === i ? "on" : ""} ${j === i && auto ? "auto" : ""}`} onClick={() => { setAuto(false); setI(j); }}>
            {x.n}<span className="bar" key={j === i ? `b${i}` : undefined} />
          </button>
        ))}
      </div>
      <div className="ba">
        <div className="box raw"><div className="h">Sebelum</div><p><span className="hl">eko blg</span> ada selisih ±<span className="hl">40jt</span> di <span className="hl">perjadin</span>, dewi <span className="hl">mnt</span> revisi max jumat</p></div>
        <div className="arrow-d">↓</div>
        <div className="box out">
          <div className="h"><span>Sesudah</span><span>{m.n}</span></div>
          <p className={sw ? "sw" : ""}>{m.t}</p>
          <div className="meta">{m.m.map((x) => <span key={x}>✓ {x}</span>)}</div>
        </div>
      </div>
    </>
  );
}

export default function Landing({ go }) {
  const tiltRef = useRef(null), howRef = useRef(null), navRef = useRef(null), rootRef = useRef(null);

  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("shown"); io.unobserve(en.target); } }),
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px" });
    rootRef.current.querySelectorAll("[data-rv]").forEach((el) => io.observe(el));
    const onScroll = () => {
      const y = scrollY;
      navRef.current?.classList.toggle("scrolled", y > 10);
      tiltRef.current?.style.setProperty("--t", Math.max(0, 1 - y / 420).toFixed(3));
      const how = howRef.current; if (!how) return;
      const r = how.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (innerHeight * 0.75 - r.top) / (r.height + innerHeight * 0.25)));
      how.style.setProperty("--hp", p.toFixed(3));
      how.querySelectorAll(".step").forEach((s, i) => s.classList.toggle("lit", p > i * 0.42 + 0.05));
    };
    addEventListener("scroll", onScroll, { passive: true }); onScroll();
    return () => { removeEventListener("scroll", onScroll); io.disconnect(); };
  }, []);

  const words = (list, start = 0, cls = "") => list.map((w, k) => <span key={w + k}><span className={`w ${cls}`} style={{ "--i": start + k }}>{w}</span>{" "}</span>);
  const kinds = ["Notulen rapat", "Sertifikat seminar", "Surat undangan", "Surat tugas", "Surat keterangan", "Sertifikat pelatihan", "Surat pemberitahuan", "Notulen RUPS"];

  return (
    <section className="view" id="landing" ref={rootRef}>
      <nav className="nav nav-l" ref={navRef}><div className="in">
        <Logo onClick={() => scrollTo({ top: 0, behavior: "smooth" })} />
        <div className="links"><a href="#cara">Cara kerja</a><a href="#fitur">Fitur</a><a href="#privasi">Privasi</a></div>
        <div className="right">
          <ThemeToggle />
          <button className="btn inv" onClick={() => go("menu")}>Buka<span className="lbl-long"> aplikasi</span> <Icon name="i-arrow" className="arr" /></button>
        </div>
      </div></nav>

      <div className="hero">
        <span className="pill">Template bawaan tersedia, nggak punya template juga bisa <span className="new">BARU</span></span>
        <h1>
          {words(["Catatan", "berantakan?"])}<br />
          {words(["Rapihin", "aja,"], 2, "grad-text")}{words(["donk!"], 4)}
        </h1>
        <p className="lead">Notulen rapat, sertifikat, dan surat resmi langsung jadi sesuai template kantor Anda, lengkap dengan kop, font, dan tabelnya.</p>
        <div className="cta">
          <button className="btn inv big" onClick={() => go("menu")}>Mulai sekarang, gratis <Icon name="i-arrow" className="arr" /></button>
          <button className="btn big" onClick={() => go("ws", "mom", { sample: true })}>Coba dengan contoh notulen</button>
        </div>
        <div className="trust"><span>Tanpa daftar akun</span><span>Tanpa instal</span><span>Tanpa simpan di server</span></div>

        <div className="tilt-wrap">
          <div className="tilt" ref={tiltRef}>
            <div className="floaty f1 t-mom"><i>✓</i>Bahasa baku PUEBI</div>
            <div className="floaty f2 t-cert"><i>48</i>sertifikat sekali klik</div>
            <div className="floaty f3 t-surat"><i>✓</i>Kop &amp; logo utuh</div>
            <div className="window"><div className="in">
              <div className="wbar"><span className="dot3"><i /><i /><i /></span><span className="url">rapihindonk / notulen</span></div>
              <div className="wgrid">
                <div className="ncard">
                  <div className="lbl">Catatan mentah <b>.txt</b></div>
                  <pre className="messy">{"rapat tgl 2/12 jam 9 di zoom\nhadir: bu dewi, eko, fajar, gita\n- "}<span className="hl">eko blg</span>{" selisih ±40jt di "}<span className="hl">perjadin</span>{"\n- dewi mnt eko revisi max jumat\n- vendor atk "}<s>telat</s>{" telat lg\n- gita: lap nov udh 90%\nnext meeting 9/12 sama jam"}<span className="caret" /></pre>
                </div>
                <div className="beam"><span>✦ Rapihin!</span></div>
                <div className="mini-paper">
                  <h4>NOTULEN RAPAT</h4>
                  <div className="s">Rapat Koordinasi Divisi Keuangan</div>
                  <div className="r"><span>Hari, Tanggal</span><span>:</span><span>Selasa, 2 Desember 2026</span></div>
                  <div className="r"><span>Waktu</span><span>:</span><span>09.00 WIB</span></div>
                  <div className="r"><span>Tempat</span><span>:</span><span>Daring (Zoom)</span></div>
                  <div className="r"><span>Peserta</span><span>:</span><span>Dewi, Eko, Fajar, Gita</span></div>
                  <table><tbody><tr><th>Tindak Lanjut</th><th>PIC</th><th>Tenggat</th></tr><tr><td>Revisi anggaran Q1</td><td>Eko</td><td>5 Des</td></tr><tr><td>Cari 2 vendor ATK</td><td>Fajar</td><td>9 Des</td></tr></tbody></table>
                </div>
              </div>
            </div></div>
            <div className="glow-under" />
          </div>
        </div>
      </div>

      <div className="marquee"><div className="track">{[...kinds, ...kinds].map((k, i) => <span key={i}>{k}</span>)}</div></div>

      <div className="sec-l center" id="cara">
        <div data-rv=""><span className="eyebrow">Cara kerja</span></div>
        <h2 data-rv="" style={{ "--d": ".08s" }}>Tiga langkah, <span className="grad-text">tanpa ribet</span></h2>
        <p className="sub" data-rv="" style={{ "--d": ".16s" }}>Dari catatan coret-coretan sampai dokumen siap tanda tangan dalam waktu kurang dari semenit.</p>
        <div className="how" ref={howRef}>
          <div className="rail"><i /></div>
          <div className="step t-mom" data-rv="" style={{ "--d": ".1s" }}><div className="n">1</div><h3>Pilih template</h3><p>Pakai template bawaan, atau upload .docx kantor Anda sekali saja.</p></div>
          <div className="step t-cert" data-rv="" style={{ "--d": ".25s" }}><div className="n">2</div><h3>Tempel isinya</h3><p>Catatan mentah, poin singkat, atau link Google Sheets. Typo nggak masalah.</p></div>
          <div className="step t-surat" data-rv="" style={{ "--d": ".4s" }}><div className="n">3</div><h3>Unduh, beres!</h3><p>Dapat .docx dengan format persis template, atau langsung cetak jadi PDF.</p></div>
        </div>
      </div>

      <div className="sec-l" id="fitur">
        <div className="center">
          <div data-rv=""><span className="eyebrow">Fitur</span></div>
          <h2 data-rv="" style={{ "--d": ".08s" }}>Satu mesin, banyak jenis dokumen</h2>
          <p className="sub" data-rv="" style={{ "--d": ".16s" }}>Upload template sekali, atau pakai template bawaan. Setelah itu cukup masukkan isinya.</p>
        </div>
        <div className="bento">
          <div className="bc wide t-mom" data-rv="zoom"><div className="in">
            <div className="fa">
              <div>
                <div className="ic"><Icon name="i-layers" /></div>
                <h3>Format ikut template,<br /><span className="grad-text">sampai ke milimeter.</span></h3>
                <p className="d">Kop, logo, margin, penomoran, dan border tabel disalin persis dari file .docx Anda. AI cuma mengganti isinya, bukan tampilannya.</p>
                <ul className="keep">
                  {["Kop surat", "Logo", "Penomoran", "Margin", "Border tabel", "Font & tanda tangan"].map((k, i) => <li key={k} style={{ "--k": i }}><i>✓</i>{k}</li>)}
                </ul>
                <div className="formula"><b>template.docx</b>+<b>catatan mentah</b>=<b className="res">dokumen rapi ✦</b></div>
              </div>
              <div className="anat">
                <span className="tagc" style={{ "--k": 0, left: 0, top: "14%" }}>Kop surat</span>
                <span className="tagc" style={{ "--k": 1, right: 0, top: "6%" }}>Logo</span>
                <span className="tagc" style={{ "--k": 2, left: -6, top: "44%" }}>Penomoran</span>
                <span className="tagc" style={{ "--k": 3, right: -6, top: "36%" }}>Margin</span>
                <span className="tagc" style={{ "--k": 4, right: 0, top: "66%" }}>Border tabel</span>
                <span className="tagc" style={{ "--k": 5, left: "4%", bottom: "8%" }}>Font &amp; TTD</span>
                <div className="doc">
                  <div className="mg" />
                  <div className="kp ae" style={{ "--k": 0 }}><div className="lg ae" style={{ "--k": 1 }} /><div className="kt"><b>PT NUSA SEJAHTERA ABADI</b><small>Jl. Merdeka No. 12, Bandung</small></div></div>
                  <h5>NOTULEN RAPAT</h5>
                  <div className="ln" style={{ width: "70%" }} /><div className="ln" style={{ width: "55%" }} />
                  <ol className="ae" style={{ "--k": 2 }}><li>Evaluasi anggaran kuartal I</li><li>Kendala pengadaan ATK</li><li>Laporan keuangan November</li></ol>
                  <table className="ae" style={{ "--k": 4 }}><tbody><tr><th>No</th><th>Tindak lanjut</th><th>PIC</th></tr><tr><td>1</td><td>Revisi anggaran</td><td>Eko</td></tr><tr><td>2</td><td>Cari vendor ATK</td><td>Fajar</td></tr></tbody></table>
                  <div className="sg ae" style={{ "--k": 5 }}>Bandung, 2 Desember 2026<br />Notulis,<br /><br /><b><u>Fajar</u></b></div>
                </div>
              </div>
            </div>
          </div></div>

          <div className="bc half t-cert" data-rv="left"><div className="in">
            <div className="ic"><Icon name="i-text" /></div>
            <h3>Bahasa baku otomatis,<br />pilih gayanya.</h3>
            <p className="d">Singkatan, typo, dan kalimat lisan dirapikan tanpa mengubah maknanya. Mau formal, ringkas, atau bahasa Inggris? Tinggal pilih.</p>
            <ModeDemo />
          </div></div>

          <div className="bc half t-surat" data-rv="right" id="privasi"><div className="in ease">
            <div className="ic"><Icon name="i-lock" /></div>
            <div className="big3"><span>Buka.</span> <span>Tempel.</span> <span>Beres.</span></div>
            <p className="d">Nggak perlu daftar, nggak perlu instal. Belum punya template? Pakai template bawaan. Template Anda diingat di browser, jadi dokumen kedua cukup satu langkah.</p>
            <div className="flow">
              <div className="fl"><span className="who">Pertama kali<span className="tm">±60 dtk</span></span><div className="chipz"><span className="c">Pilih template</span><span className="ar">→</span><span className="c">Tempel catatan</span><span className="ar">→</span><span className="c g">Unduh</span></div></div>
              <div className="fl next"><span className="who">Seterusnya<span className="tm">±30 dtk ⚡</span></span><div className="chipz"><span className="c x">Pilih template</span><span className="c">Tempel catatan</span><span className="ar">→</span><span className="c g">Unduh</span></div></div>
            </div>
            <div className="perks">
              <div className="perk"><i>🙅</i><div>Tanpa akun<small>langsung pakai</small></div></div>
              <div className="perk"><i>⚡</i><div>Tanpa instal<small>jalan di browser</small></div></div>
              <div className="perk"><i>🔒</i><div>Tanpa simpan di server<small>diproses sesaat</small></div></div>
              <div className="perk"><i>📱</i><div>Bisa dari HP<small>tampilan responsif</small></div></div>
            </div>
          </div></div>
        </div>
      </div>

      <div className="final" data-rv="zoom">
        <div className="box2">
          <svg className="mark" style={{ filter: "drop-shadow(0 12px 30px rgba(192,38,211,.5))" }}><use href="#logo" /></svg>
          <h2>Notulen berikutnya,<br /><span className="grad-text">biar kami yang rapihin.</span></h2>
          <p>Gratis dicoba, tanpa daftar akun.</p>
          <button className="btn inv big" onClick={() => go("menu")}>Mulai sekarang <Icon name="i-arrow" className="arr" /></button>
        </div>
      </div>

      <footer className="f">
        <Logo small onClick={() => scrollTo({ top: 0, behavior: "smooth" })} />
        <span>Dokumen tidak disimpan di server RapihinDonk!. Isinya dikirim ke layanan AI (Google Gemini) untuk dirapikan, jadi hindari data yang sangat rahasia. Template tersimpan hanya di browser Anda.</span>
      </footer>
    </section>
  );
}
