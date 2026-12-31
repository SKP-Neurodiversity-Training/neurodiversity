// End-to-end test in a real browser, against the pretend Apps Script.   node tests/e2e.mjs
// Uses Playwright (npm i -D playwright, or any global install) with Chrome.
import { createRequire } from "node:module";
import fs from "node:fs";
import assert from "node:assert/strict";

process.env.TEST_COURSE = "1";
const PORT = 8799, BASE = `http://localhost:${PORT}/neurodiversity`;
const { start, sheetData } = await import("../tools/mock-apps-script.mjs");
const require = createRequire(import.meta.url);
let playwright;
for (const p of ["playwright", "/opt/npm-tools/node_modules/playwright"]) { try { playwright = require(p); break; } catch (e) {} }
if (!playwright) { console.error("Playwright isn't installed."); process.exit(1); }

const server = await start(PORT);
const browser = await playwright.chromium.launch({ channel: fs.existsSync("/usr/bin/google-chrome") ? "chrome" : undefined });
const shots = process.env.SHOTS || "";
const errors = [];
async function newPage(name) {
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${name} console: ${m.text()}`); });
  page.on("dialog", (d) => d.accept());
  return page;
}
const shot = async (page, file) => { if (shots) await page.screenshot({ path: `${shots}/${file}.png`, fullPage: true }); };
const step = (t) => console.log("•", t);

try {
  // ---------- Trainer signs in ----------
  const T = await newPage("trainer");
  await T.goto(`${BASE}/trainer/`);
  await T.fill('input[name="pw"]', "wrong");
  await T.click("text=Sign in");
  await T.waitForSelector("text=That password didn't work.");
  await T.fill('input[name="pw"]', "test-password");
  await T.click("text=Sign in");
  await T.waitForSelector("text=Trainer portal");
  step("trainer signs in (wrong password refused)");

  // ---------- Add learners ----------
  await T.click('[data-tab="learners"]');
  await T.fill('#add input[name="name"]', "Sam");
  await T.fill('#add input[name="org"]', "Treetops");
  await T.click("text=Add and make their link");
  await T.waitForSelector("#newlink .good");
  const samLink = (await T.textContent("#newlink .good p:nth-child(2)")).trim();
  assert.match(samLink, /\/me\/\?s=/);
  await T.selectOption('#add select[name="group"]', "parent");
  await T.fill('#add input[name="name"]', "Jo");
  await T.click("text=Add and make their link");
  await T.waitForSelector("#newlink .good >> text=Jo");
  const joLink = (await T.textContent("#newlink .good p:nth-child(2)")).trim();
  await T.fill('#add input[name="name"]', "sam");
  await T.selectOption('#add select[name="group"]', "organisation");
  await T.click("text=Add and make their link");
  await T.waitForSelector("text=There's already a learner with that name");
  step("adds an organisation learner and a parent carer; duplicate names refused");

  // Group filter
  await T.click('[data-group="parent"]');
  assert.equal(await T.locator("table.data tbody tr").count(), 1);
  await T.click('[data-group="org:Treetops"]');
  assert.equal(await T.locator("table.data tbody tr").count(), 1);
  assert.ok(await T.isVisible("text=Sam"));
  await T.click('[data-group="all"]');
  step("filters learners by organisation and parent carers");

  // ---------- Assignments ----------
  await T.click('[data-tab="assignments"]');
  await T.check('input[name="lid"] >> nth=0'); // sorted by name: Jo, Sam
  await T.selectOption('#set select[name="module"]', "module-1");
  await T.selectOption('#set select[name="feedback"]', "end");
  await T.fill('#set input[name="due"]', "2027-02-01");
  await T.click("text=Set it");
  await T.waitForSelector("table.data >> text=Jo");
  await T.uncheck('input[name="lid"] >> nth=0');
  await T.check('input[name="lid"] >> nth=1');
  await T.selectOption('#set select[name="module"]', "module-1");
  await T.selectOption('#set select[name="feedback"]', "each");
  await T.fill('#set input[name="due"]', "2020-01-01");
  await T.click("text=Set it");
  await T.waitForSelector("text=Overdue (1 Jan 2020)");
  await T.click('[data-af="overdue"]');
  assert.equal(await T.locator("table.data tbody tr").count(), 1);
  await T.click('[data-af="open"]');
  step("sets modules with due dates and feedback timing; overdue filter works");
  await shot(T, "trainer-assignments");

  // ---------- Gate ----------
  const G = await newPage("gate");
  await G.goto(`${BASE}/module/?c=test-course&m=module-1`);
  await G.waitForURL(/\/me\/\?next=/);
  step("course pages send visitors who aren't signed in to the sign-in page");

  // ---------- Sam sets up with the personal link ----------
  const S = await newPage("sam");
  await S.goto(samLink.replace("http://localhost:8787", `http://localhost:${PORT}`));
  await S.waitForSelector("text=Welcome, Sam");
  await S.fill('input[name="pw"]', "sams-password");
  await S.fill('input[name="pw2"]', "sams-password");
  await S.fill('input[name="pin"]', "2468");
  await S.fill('input[name="pin2"]', "2468");
  await S.click("text=Set up my page");
  await S.waitForSelector("text=Hello, Sam");
  await S.waitForSelector("text=Overdue: was due 1 Jan 2020");
  step("Sam sets a password and PIN from the personal link and sees the assignment");
  const row = sheetData("Learners").find((r) => r[1] === "Sam");
  assert.ok(!row.join("|").includes("2468") && !row.join("|").includes("sams-password"), "PIN and password are stored scrambled");

  // ---------- Sam does module 1, feedback after each ----------
  await S.click("text=Start");
  await S.waitForSelector("h1:has-text('Module title')");
  await S.waitForSelector("text=Watch the video");
  await S.waitForSelector("text=Crib sheet");
  await S.click("text=Start the check");
  // 1 confidence before
  await S.click("#go");
  await S.waitForSelector("text=Please choose a rating for each statement.");
  for (const o of ["o1", "o2"]) await S.check(`input[name="act-confidence-before-${o}"][value="2"]`);
  await S.click("#go");
  // 2 multiple choice (right answer is option 1)
  await S.check('input[name="act-q1-opt"][value="1"]');
  await S.click("#go");
  await S.waitForSelector("text=✓ That's right.");
  await S.click("#go");
  // 3 matching
  const sels = S.locator(".match select");
  for (let i = 0; i < (await sels.count()); i++) await sels.nth(i).selectOption(String(i));
  await S.click("#go");
  await S.waitForSelector("text=✓ That's right.");
  await S.click("#go");
  // 4 ordering: sort with the ▲ buttons
  const want = ["First step", "Second step", "Third step"];
  for (let pass = 0; pass < 4; pass++) {
    const cur = await S.locator(".order .step").allTextContents();
    for (let k = 1; k < cur.length; k++) if (want.indexOf(cur[k]) < want.indexOf(cur[k - 1])) { await S.click(`.order button[data-k="${k}"][data-d="-1"]`); break; }
  }
  assert.deepEqual(await S.locator(".order .step").allTextContents(), want);
  await S.click("#go");
  await S.waitForSelector("text=✓ That's right.");
  await S.click("#go");
  // 5 scenario (privacy reminder shown)
  await S.waitForSelector("text=Please don't include names, or any details about a child");
  await S.fill("textarea", "I would ask them calmly what would help right now.");
  await S.click("#go");
  await S.waitForSelector("text=This goes to your trainer");
  await S.click("#go");
  // 6 reflection, at least 20 words
  await S.fill("textarea", "Too short.");
  await S.click("#go");
  await S.waitForSelector("text=Please write at least 20 words.");
  await S.fill("textarea", "This module helped me think about how the words we use shape how children and adults are seen, and how I can choose language that respects people and their experiences every day.");
  await S.click("#go");
  await S.click("#go");
  // 7 confidence after
  for (const o of ["o1", "o2"]) await S.check(`input[name="act-confidence-after-${o}"][value="4"]`);
  await S.click("#go");
  await S.waitForSelector("text=✓ Your answers are saved.");
  await S.waitForSelector("text=Quick questions: 3 of 3 right.");
  await S.waitForSelector("text=2 written answers sent to your trainer.");
  await shot(S, "learner-finished");
  step("Sam completes every activity type with feedback after each question");

  // Ask the trainer
  await S.click("text=🙋 Ask the trainer");
  await S.fill("#ask-text", "Could you suggest more reading?");
  await S.click("#ask-send");
  await S.waitForSelector("text=Question sent ✓");
  await S.click("#ask-ok");
  step("Sam asks the trainer a question");

  // ---------- Trainer marks ----------
  await T.reload();
  await T.waitForSelector('[data-tab="marking"] .count');
  assert.equal((await T.textContent('[data-tab="marking"] .count')).trim(), "2");
  await T.click('[data-tab="marking"]');
  for (let k = 0; k < 2; k++) {
    const f = T.locator("form[data-ans]").first();
    await f.locator('input[value="met"]').check();
    await f.locator("textarea").fill(k === 0 ? "A calm, kind response." : "Thoughtful reflection, well done.");
    await f.locator("button[type=submit]").click();
    await T.waitForFunction((n) => document.querySelectorAll("form[data-ans]").length === n, 1 - k);
  }
  await T.click("text=Mark module complete");
  await T.waitForSelector("text=Nothing ready.");
  await T.click('[data-tab="questions"]');
  await T.fill('form[data-q] textarea', "Try the Neurodiversity Terms page by Nick Walker.");
  await T.click("text=Send reply");
  await T.waitForSelector("text=Update reply");
  await T.click('[data-tab="results"]');
  await T.selectOption("#who", { label: "Sam (Treetops)" });
  await T.waitForSelector("text=Mark the whole course complete");
  await T.click("text=Mark the whole course complete");
  await T.waitForSelector("text=Certificate reference");
  await shot(T, "trainer-results");
  step("trainer marks written answers, marks the module and course complete, replies to the question");

  // ---------- Sam sees feedback, progress and certificate ----------
  await S.goto(`${BASE}/me/`);
  await S.waitForSelector("text=Thoughtful reflection, well done.");
  await S.waitForSelector("text=Try the Neurodiversity Terms page by Nick Walker.");
  await S.waitForSelector("text=✓ Marked complete");
  assert.equal(await S.locator(".outcomes .rag-green").count(), 2);
  await shot(S, "learner-page");
  await S.click("text=Download my certificate");
  await S.fill('#cert-dialog input[name="n"]', "Samantha Example-Name");
  const [dl] = await Promise.all([S.waitForEvent("download"), S.click("text=Download PDF")]);
  const pdf = fs.readFileSync(await dl.path(), "latin1");
  assert.ok(pdf.startsWith("%PDF-1.4") && pdf.includes("Samantha Example-Name") && pdf.includes("%%EOF"));
  if (shots) fs.writeFileSync(`${shots}/certificate.pdf`, pdf, "latin1");
  const everything = JSON.stringify([...["Learners", "Answers", "Questions", "Completions", "Assignments"].map(sheetData)]);
  assert.ok(!everything.includes("Samantha"), "the certificate name is never sent or saved");
  step("Sam sees feedback, green outcomes and downloads a PDF certificate (name not stored)");

  // Sign in by name on another device
  const S2 = await newPage("sam-2");
  await S2.goto(`${BASE}/signin/`);
  await S2.waitForSelector("h1:has-text('Sign in')");
  await S2.fill('input[name="name"]', "sam");
  await S2.fill('input[name="pw"]', "sams-password");
  await S2.fill('input[name="pin"]', "2468");
  await S2.click("button:has-text('Sign in')");
  await S2.waitForSelector("text=Hello, Sam");
  step("Sam signs in on another device with name, password and PIN");

  // ---------- Jo: feedback at the end ----------
  const J = await newPage("jo");
  await J.goto(joLink.replace("http://localhost:8787", `http://localhost:${PORT}`));
  await J.fill('input[name="pw"]', "jos-password"); await J.fill('input[name="pw2"]', "jos-password");
  await J.fill('input[name="pin"]', "1357"); await J.fill('input[name="pin2"]', "1357");
  await J.click("text=Set up my page");
  await J.waitForSelector("text=Hello, Jo");
  await J.click("text=Start");
  await J.click("text=Start the check");
  await J.waitForSelector("text=You'll see how you did at the end.", { state: "detached" }).catch(() => {});
  for (const o of ["o1", "o2"]) await J.check(`input[name="act-confidence-before-${o}"][value="1"]`);
  await J.click("#go");
  await J.check('input[name="act-q1-opt"][value="0"]');   // wrong
  await J.click("#go");
  assert.equal(await J.locator("text=Not quite.").count(), 0, "no feedback until the end");
  const js = J.locator(".match select"); for (let i = 0; i < (await js.count()); i++) await js.nth(i).selectOption(String(i));
  await J.click("#go");
  await J.click("#go"); // order as shuffled
  await J.fill("textarea", "I would listen first."); await J.click("#go");
  await J.fill("textarea", "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty"); await J.click("#go");
  for (const o of ["o1", "o2"]) await J.check(`input[name="act-confidence-after-${o}"][value="3"]`);
  await J.click("#go");
  await J.waitForSelector("text=✓ Your answers are saved.");
  await J.waitForSelector(".feedback.wrong >> text=Not quite.");
  step("Jo's assignment shows feedback at the end instead");

  // ---------- Temporary sign-in ----------
  await T.reload();
  await T.waitForSelector("text=Updated");
  await T.click('[data-tab="learners"]');
  await T.click('tr:has-text("Jo") >> text=🔑 Temporary sign-in');
  await T.check("#np");
  await T.click("#mk");
  const msg = await T.textContent("#portal-dialog pre");
  await T.click("#dn");
  const pw = /Password: (\S+)/.exec(msg)[1], pin = /PIN: (\d+)/.exec(msg)[1];
  const J2 = await newPage("jo-2");
  await J2.goto(`${BASE}/me/`);
  await J2.fill('input[name="name"]', "Jo"); await J2.fill('input[name="pw"]', pw); await J2.fill('input[name="pin"]', pin);
  await J2.click("button:has-text('Sign in')");
  await J2.waitForSelector("text=Choose your own password");
  await J2.fill('input[name="pw"]', "jos-new-pass"); await J2.fill('input[name="pw2"]', "jos-new-pass");
  await J2.click("text=Save my password");
  await J2.waitForSelector("text=Choose your own PIN");
  await J2.fill('input[name="pin"]', "8642"); await J2.fill('input[name="pin2"]', "8642");
  await J2.click("text=Save my PIN");
  await J2.waitForSelector("text=Hello, Jo");
  step("temporary sign-in makes Jo choose a new password and PIN");

  // ---------- Archive, rename, delete-by, delete ----------
  await T.click('tr:has-text("Sam") >> text=Edit');
  await T.fill('#portal-dialog input[name="name"]', "Sam T");
  await T.fill('#portal-dialog input[name="ends"]', "2020-01-01");
  await T.click("#portal-dialog >> text=Save");
  await T.waitForSelector("td >> text=Sam T");
  await T.click('[data-tab="deletion"]');
  await T.waitForSelector("text=(overdue)");
  await shot(T, "trainer-delete-by");
  await T.click('tr:has-text("Jo") >> text=Archive').catch(() => {});
  await T.click('[data-tab="learners"]');
  await T.click('tr:has-text("Jo") >> text=Archive');
  await T.waitForSelector('tr:has-text("Jo")', { state: "detached" });
  await J.goto(`${BASE}/me/`);
  await J.waitForSelector("text=You've been signed out");
  await T.click('[data-tab="deletion"]');
  await T.click('tr:has-text("Sam T") >> text=Delete all data');
  await T.click('tr:has-text("Sam T") >> text=Tap again to confirm');
  await T.waitForSelector('tr:has-text("Sam T")', { state: "detached" });
  assert.ok(!JSON.stringify(sheetData("Answers")).includes("calmly"), "deleting removes the learner's answers");
  step("rename, course end and delete-by reminder, archive signs out, delete removes everything");

  // ---------- Portal opens from the saved copy when offline ----------
  await T.route("**/exec", (r) => r.abort());
  await T.reload();
  await T.waitForSelector("text=Couldn't update");
  await T.waitForSelector("text=Trainer portal");
  await T.unroute("**/exec");
  step("portal opens instantly from its saved copy, even offline");

  // ---------- Update banner and pressed-button colour ----------
  const U = await newPage("update");
  await U.route("**/version.json*", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{ "v": "29991231-1" }' }));
  await U.goto(`${BASE}/`);
  await U.waitForSelector("text=A new update is ready", { timeout: 9000 });
  await shot(U, "home");
  step("update banner appears when a new version is published");

  // ---------- Dark mode and crib sheet ----------
  await T.goto(`${BASE}/crib/?c=test-course&m=module-1`);
  await T.waitForSelector("text=Words and meanings");
  await T.click(".theme-toggle");
  assert.equal(await T.evaluate(() => document.documentElement.dataset.theme), "dark");
  await shot(T, "crib-dark");
  step("crib sheet and dark mode");

  assert.deepEqual(errors.filter((e) => !/Failed to load resource|ERR_FAILED|net::/.test(e)), [], "no page errors");
  console.log("\nAll end-to-end checks passed ✓");
} catch (e) {
  console.error("\n✗ FAILED:", e.message);
  for (const ctx of browser.contexts()) for (const pg of ctx.pages()) { try { await pg.screenshot({ path: `/tmp/fail-${browser.contexts().indexOf(ctx)}.png`, fullPage: true }); } catch (x) {} }
  if (errors.length) console.error(errors.join("\n"));
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
