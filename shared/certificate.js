/* SKP Neurodiversity Training – CPD certificates as PDF files, made on the learner's own device.
 * The learner types the name they want on the certificate. It goes into the PDF only: it is never sent or saved.
 * No libraries: this writes a small PDF directly, using the standard Helvetica fonts that every PDF reader has.
 */
(function () {
  "use strict";
  const W = 842, H = 595;   // A4 landscape, in points
  const hex = (h) => [0, 2, 4].map((i) => (parseInt(h.slice(i + 1, i + 3), 16) / 255).toFixed(3)).join(" ");
  // Helvetica has the same widths as Arial, so the browser can measure text for centring.
  const ctx = document.createElement("canvas").getContext("2d");
  const width = (text, size, bold) => { ctx.font = `${bold ? "bold " : ""}100px Arial, Helvetica, "Liberation Sans", sans-serif`; return (ctx.measureText(text).width / 100) * size; };
  // PDF text uses Windows-1252: keep accents (é, ü …) and curly quotes, swap anything else for "?".
  const CP1252 = { "€": 128, "‚": 130, "„": 132, "…": 133, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "—": 151 };
  function bytes(text) {
    let out = "";
    for (const ch of String(text)) {
      const c = ch.codePointAt(0);
      let b = CP1252[ch] || (c < 128 || (c >= 160 && c < 256) ? c : 63);
      const s = String.fromCharCode(b);
      out += s === "(" || s === ")" || s === "\\" ? "\\" + s : b < 32 || b > 126 ? "\\" + b.toString(8).padStart(3, "0") : s;
    }
    return out;
  }
  function fit(text, size, bold, max) { while (size > 10 && width(text, size, bold) > max) size -= 1; return size; }

  // details: { name, course, hours, completed (date text), ref, trainer, partner }
  function make(d) {
    const ops = [];
    const rect = (x, y, w, h, colour, fill, lw) => ops.push(`${lw || 1} w ${hex(colour)} ${fill ? "rg" : "RG"} ${x} ${y} ${w} ${h} re ${fill ? "f" : "S"}`);
    const text = (t, y, size, bold, colour) => { const s = fit(t, size, bold, W - 160); const x = (W - width(t, s, bold)) / 2; ops.push(`BT /${bold ? "F2" : "F1"} ${s} Tf ${hex(colour || "#1d2445")} rg ${x.toFixed(1)} ${y} Td (${bytes(t)}) Tj ET`); };
    rect(0, 0, W, H, "#fbf8f1", true);
    rect(22, 22, W - 44, H - 44, "#014d9d", false, 4);
    rect(32, 32, W - 64, H - 64, "#ef6014", false, 1.5);
    rect(32, H - 104, W - 64, 72, "#0b2452", true);
    text("SKP Neurodiversity Training", H - 78, 26, true, "#ffffff");
    text("CERTIFICATE OF CONTINUING PROFESSIONAL DEVELOPMENT", H - 150, 14, true, "#ef6014");
    text("This is to certify that", H - 196, 16, false);
    text(d.name, H - 248, 36, true, "#014d9d");
    rect(W / 2 - 200, H - 262, 400, 1.5, "#f39a12", true);
    text("has completed the course", H - 300, 16, false);
    text(d.course, H - 342, 26, true);
    text(`${d.hours ? d.hours + " CPD hour" + (Number(d.hours) === 1 ? "" : "s") + "  ·  " : ""}Completed ${d.completed}`, H - 380, 15, false, "#545b78");
    text(d.trainer || "Simon Preston", 112, 16, true);
    text("Trainer", 92, 12, false, "#545b78");
    if (d.partner) text(`Delivered in partnership with ${d.partner}`, 64, 11, false, "#545b78");
    if (d.ref) text(`Certificate reference ${d.ref}`, 46, 9, false, "#545b78");
    const stream = ops.join("\n");
    const objs = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`,
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
      `<< /Title (${bytes("CPD certificate: " + d.course)}) /Creator (SKP Neurodiversity Training) >>`,
    ];
    let pdf = "%PDF-1.4\n", offsets = [];
    objs.forEach((o, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = pdf.length;
    pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
    pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 7 0 R >>\nstartxref\n${xref}\n%%EOF`;
    const buf = new Uint8Array(pdf.length); for (let i = 0; i < pdf.length; i++) buf[i] = pdf.charCodeAt(i) & 255;
    return new Blob([buf], { type: "application/pdf" });
  }
  // A short reference that the trainer can match to the learner's completion in the portal.
  async function ref(learnerId, course, completed) {
    const data = new TextEncoder().encode(`${learnerId}|${course}|${completed}`);
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
    return [...h.slice(0, 4)].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  }
  function download(blob, filename) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  window.SKPND = Object.assign(window.SKPND || {}, { makeCertificate: make, certificateRef: ref, downloadFile: download });
})();
