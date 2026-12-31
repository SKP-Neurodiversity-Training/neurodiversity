// Local pretend Apps Script, for testing before anything is pushed.
//
// It runs the REAL trainer/google-apps-script.js against an in-memory "Google Sheet", and serves the site,
// so the site behaves just as it will on GitHub Pages with the real script behind it.
//
//   node tools/mock-apps-script.mjs            → http://localhost:8787/neurodiversity/
//   PORT=9000 PASSWORD=secret node tools/mock-apps-script.mjs
//
// The trainer password for the pretend script is "test-password" unless PASSWORD is set.
// Nothing is saved: stopping the server forgets everything.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.PORT || 8787);
const PASSWORD = process.env.PASSWORD || "test-password";
const BASE = "/neurodiversity";
const TEST_COURSE = process.env.TEST_COURSE === "1";

/* ---------- a pretend Google Sheet ---------- */
class Range {
  constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
  getValues() { const out = []; for (let i = 0; i < this.nr; i++) { const row = this.sh.data[this.r - 1 + i] || []; const o = []; for (let j = 0; j < this.nc; j++) o.push(row[this.c - 1 + j] ?? ""); out.push(o); } return out; }
  getValue() { return this.getValues()[0][0]; }
  setValues(v) { for (let i = 0; i < this.nr; i++) { const row = (this.sh.data[this.r - 1 + i] ||= []); for (let j = 0; j < this.nc; j++) row[this.c - 1 + j] = v[i][j]; } return this; }
  setValue(v) { return this.setValues([[v]]); }
  setFontWeight() { return this; }
}
class Sheet {
  constructor(name) { this.name = name; this.data = []; }
  getName() { return this.name; }
  appendRow(row) { this.data.push(row.slice()); return this; }
  getLastRow() { return this.data.length; }
  getLastColumn() { return this.data.reduce((m, r) => Math.max(m, r.length), 0); }
  getRange(r, c, nr = 1, nc = 1) { return new Range(this, r, c, nr, nc); }
  getDataRange() { return new Range(this, 1, 1, this.getLastRow(), this.getLastColumn()); }
  deleteRow(r) { this.data.splice(r - 1, 1); }
  setFrozenRows() { return this; }
}
const sheets = new Map();
const spreadsheet = {
  getName: () => "Pretend sheet",
  getSheetByName: (n) => sheets.get(n) || null,
  insertSheet: (n) => { const s = new Sheet(n); sheets.set(n, s); return s; },
};
const cache = new Map();
const globals = {
  SpreadsheetApp: { getActiveSpreadsheet: () => spreadsheet, getActive: () => spreadsheet },
  Utilities: {
    DigestAlgorithm: { SHA_256: "sha256" }, Charset: { UTF_8: "utf8" },
    computeDigest: (_alg, text) => [...crypto.createHash("sha256").update(String(text), "utf8").digest()].map((b) => (b > 127 ? b - 256 : b)),
    getUuid: () => crypto.randomUUID(),
  },
  ContentService: { MimeType: { JSON: "json" }, createTextOutput: (s) => ({ text: s, setMimeType() { return this; } }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) ?? null, put: (k, v) => cache.set(k, v) }) },
  Logger: { log: () => {} },
  console,
};
let code = fs.readFileSync(path.join(ROOT, "trainer/google-apps-script.js"), "utf8");
if (!/const TRAINER_PASSWORD = "CHANGE-THIS-PASSWORD";/.test(code)) {
  console.error("⚠️  trainer/google-apps-script.js must say CHANGE-THIS-PASSWORD before it goes in GitHub.");
  process.exit(1);
}
code = code.replace('const TRAINER_PASSWORD = "CHANGE-THIS-PASSWORD";', `const TRAINER_PASSWORD = ${JSON.stringify(PASSWORD)};`);
const ctx = vm.createContext(globals);
vm.runInContext(code + "\n;globalThis.__doPost = doPost; globalThis.__doGet = doGet; globalThis.__sheets = true;", ctx);

export function call(body) { return JSON.parse(ctx.__doPost({ postData: { contents: typeof body === "string" ? body : JSON.stringify(body) } }).text); }
export function resetData() { sheets.clear(); cache.clear(); }
export function sheetData(name) { return sheets.get(name)?.data || []; }

/* ---------- the web server ---------- */
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon" };
export function start(port = PORT) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/exec") {
      if (req.method === "GET") { res.writeHead(200, { "content-type": "application/json" }); return res.end(ctx.__doGet({ parameter: {} }).text); }
      let body = ""; req.on("data", (c) => (body += c));
      return req.on("end", () => {
        let out; try { out = ctx.__doPost({ postData: { contents: body } }).text; } catch (e) { out = JSON.stringify({ ok: false, error: String(e) }); }
        res.writeHead(200, { "content-type": "application/json" }); res.end(out);
      });
    }
    if (url.pathname === "/__reset") { resetData(); res.writeHead(200); return res.end("ok"); }
    if (url.pathname === "/" ) { res.writeHead(302, { location: BASE + "/" }); return res.end(); }
    if (!url.pathname.startsWith(BASE + "/") && url.pathname !== BASE) { res.writeHead(404); return res.end("Not found"); }
    let rel = decodeURIComponent(url.pathname.slice(BASE.length)) || "/";
    if (rel.endsWith("/")) rel += "index.html";
    let file = path.join(ROOT, path.normalize(rel));
    // With TEST_COURSE=1, a test-only course (tests/fixtures/test-course.js) appears on the site. It's never published.
    if (TEST_COURSE && rel === "/courses/test-course.js") file = path.join(ROOT, "tests/fixtures/test-course.js");
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) { res.writeHead(302, { location: url.pathname + "/" }); return res.end(); }
      res.writeHead(404); return res.end("Not found");
    }
    let data = fs.readFileSync(file);
    // Point the site at this pretend script instead of the real one.
    if (rel === "/shared/config.js") data = Buffer.from(String(data).replace(/API_URL:\s*"[^"]*"/, 'API_URL: "/exec"'));
    if (TEST_COURSE && rel === "/courses/index.js") data = Buffer.from(String(data) + '\nwindow.SKPND_COURSES.push("test-course");\n');
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(data);
  });
  return new Promise((resolve) => server.listen(port, () => resolve(server)));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  start().then(() => console.log(`Pretend Apps Script running. Site: http://localhost:${PORT}${BASE}/   Trainer password: ${PASSWORD}`));
}
