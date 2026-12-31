//
// SKP Neurodiversity Training – learners, answers, marking and questions (Google Apps Script)
//
// SET UP (first time)
// 1. Make a new Google Sheet in your own Google account, called "SKP Neurodiversity Training – data".
// 2. Extensions → Apps Script. Delete what's there and paste in this whole file.
// 3. Change the password on the line that starts  const TRAINER_PASSWORD  (line 31). Save (💾).
// 4. Choose  checkSetup  in the menu at the top, then ▶ Run, and allow the permissions.
// 5. Deploy → New deployment → ⚙️ Web app. Execute as: Me. Who has access: Anyone. Deploy.
// 6. Copy the web app address (it ends in /exec) into shared/config.js as API_URL.
//
// AFTER CHANGING THIS SCRIPT
// Paste the new version in, put your password back on line 31, save, then
// Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy. The address stays the same.
//
// Tabs it uses (created automatically):
//   Learners     – first name, group (organisation or parent carer), scrambled password and PIN
//   Assignments  – courses or modules you've set, with due dates and feedback timing
//   Answers      – every answer a learner sends; written answers wait here for your marking
//   Completions  – modules and courses you've marked complete (a course completion unlocks the certificate)
//   Questions    – "Ask the trainer" questions and your replies
//   Problems     – anything that went wrong, so it can be looked into
//
// Learners can only add answers and read their OWN data (personal link or name + password + PIN).
// Everything else needs the trainer password. Keep the password out of GitHub: this file in GitHub
// always says CHANGE-THIS-PASSWORD.
//
// Privacy: store first names (or nicknames) and organisation only. No surnames, emails or children's details.
//

const TRAINER_PASSWORD = "CHANGE-THIS-PASSWORD";

const LEARNER_HEADERS = ["Learner ID", "Name", "Group", "Organisation", "PIN (scrambled)", "Salt", "Created", "PIN set", "Failed tries", "Locked until", "Sessions (scrambled)", "Password (scrambled)", "Temporary sign-in", "Archived", "Course ends"];
const ASSIGNMENT_HEADERS = ["Assignment ID", "Learner ID", "Course", "Module", "Due", "Feedback", "Note", "Created"];
const ANSWER_HEADERS = ["Answer ID", "Learner ID", "Course", "Module", "Activity", "Type", "Outcome", "Answer", "Auto result", "Status", "Mark", "Feedback", "Submitted", "Marked", "Assignment ID"];
const COMPLETION_HEADERS = ["Learner ID", "Course", "Module", "Completed", "Note"];
const QUESTION_HEADERS = ["Question ID", "Learner ID", "Course", "Module", "Question", "Asked", "Reply", "Replied"];
const PASSWORD_MIN = 6;
const MAX_TRIES = 5, LOCK_MINUTES = 15, SESSION_DAYS_REMEMBER = 180, SESSION_HOURS_SHORT = 12, TEMP_DAYS = 14;
const TRAINER_MAX_TRIES = 10;
const MARKS = ["met", "partly", "not-yet"];

/* ---------- sheets ---------- */
function sheet_(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(headers);
    sh.setFrozenRows(1);
  }
  const have = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0];
  if (have.length < headers.length || have.some(function (h, i) { return headers[i] && h !== headers[i]; })) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  }
  sh.getRange(1, 1, 1, headers.length).setFontWeight("bold");
  return sh;
}
const learners_ = () => sheet_("Learners", LEARNER_HEADERS);
const assignments_ = () => sheet_("Assignments", ASSIGNMENT_HEADERS);
const answers_ = () => sheet_("Answers", ANSWER_HEADERS);
const completions_ = () => sheet_("Completions", COMPLETION_HEADERS);
const questions_ = () => sheet_("Questions", QUESTION_HEADERS);

function rows_(sh) { const v = sh.getDataRange().getValues(); v.shift(); return v; }
// Text that starts with = + - @ is stored with a ' first, so the sheet never treats it as a formula.
function safe_(v, max) { const s = String(v == null ? "" : v).slice(0, max || 200); return /^[=+\-@]/.test(s) ? "'" + s : s; }
function clean_(v) { return String(v == null ? "" : v).replace(/^'/, ""); }
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
function hash_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8)
    .map(function (b) { return ((b + 256) % 256).toString(16).padStart(2, "0"); }).join("");
}
function randomId_(len) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  let s = "";
  while (s.length < len) {
    const u = Utilities.getUuid().replace(/-/g, "");
    for (let i = 0; i + 2 <= u.length && s.length < len; i += 2) s += chars[parseInt(u.substr(i, 2), 16) % chars.length];
  }
  return s;
}
function id_(v, max) { return String(v == null ? "" : v).replace(/[^A-Za-z0-9_\-]/g, "").slice(0, max || 60); }
function date_(v) { if (!v) return ""; const d = new Date(v); return isNaN(d.getTime()) ? "" : d.toISOString(); }
function dueDate_(v) { const s = String(v || ""); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : ""; }

/* ---------- learners and sign-in ---------- */
// Learner columns (0-based): 0 id, 1 name, 2 group, 3 organisation, 4 PIN, 5 salt, 6 created, 7 PIN set,
// 8 failed tries, 9 locked until, 10 sessions, 11 password, 12 temporary sign-in, 13 archived, 14 course ends.
function findLearner_(lid) {
  const sh = learners_(), rows = rows_(sh);
  for (let i = 0; i < rows.length; i++) if (String(rows[i][0]) === String(lid)) return { sh: sh, row: i + 2, r: rows[i] };
  return null;
}
function sessions_(st) { try { return JSON.parse(st.r[10] || "[]"); } catch (e) { return []; } }
const archived_ = (st) => !!(st && st.r[13]);
function checkToken_(lid, token) {
  if (!lid || !token) return null;
  const st = findLearner_(lid); if (!st || archived_(st)) return null;
  const now = Date.now(), h = hash_(String(token));
  return sessions_(st).some(function (s) { return s.h === h && s.exp > now; }) ? st : null;
}
function newSession_(st, remember) {
  const token = randomId_(40), now = Date.now();
  const list = sessions_(st).filter(function (s) { return s.exp > now; }).slice(-4);
  list.push({ h: hash_(token), exp: now + (remember ? SESSION_DAYS_REMEMBER * 864e5 : SESSION_HOURS_SHORT * 36e5) });
  st.sh.getRange(st.row, 11).setValue(JSON.stringify(list));
  return token;
}
function pinHash_(salt, pin) { return hash_(salt + "|pin|" + pin); }
function pwHash_(salt, pw) { return hash_(salt + "|password|" + pw); }
function temp_(r) { try { return r[12] ? JSON.parse(r[12]) : null; } catch (e) { return null; } }
// What the learner must change before using the site: "", "password", "pin" or "both".
function mustChange_(r) { const t = temp_(r); if (!t) return ""; if (t.pwDone) return t.pin ? "pin" : ""; return t.pin ? "both" : "password"; }
function lockedFor_(st) { const until = st.r[9] ? new Date(st.r[9]).getTime() : 0; return until > Date.now() ? Math.ceil((until - Date.now()) / 60000) : 0; }
function wrongTry_(st) {
  const tries = (Number(st.r[8]) || 0) + 1;
  if (tries >= MAX_TRIES) { st.sh.getRange(st.row, 9, 1, 2).setValues([[0, new Date(Date.now() + LOCK_MINUTES * 60000)]]); return { ok: false, error: "locked", minutes: LOCK_MINUTES }; }
  st.sh.getRange(st.row, 9).setValue(tries);
  return null;
}
function learnerOut_(r) {
  return { id: clean_(r[0]), name: clean_(r[1]), group: clean_(r[2]) === "parent" ? "parent" : "organisation", organisation: clean_(r[3]),
    hasPin: !!r[4], hasPassword: !!r[11], created: date_(r[6]), temp: !!r[12], archived: date_(r[13]), courseEnds: r[14] ? dueDate_(r[14]) || date_(r[14]).slice(0, 10) : "" };
}
function allLearners_() { return rows_(learners_()).map(learnerOut_); }

// First visit with the personal link: is the account set up yet?
function status_(d) {
  const st = findLearner_(d.learnerId); if (!st) return { ok: false, error: "no-learner" };
  if (archived_(st)) return { ok: false, error: "archived" };
  return { ok: true, name: clean_(st.r[1]), hasPin: !!st.r[4], hasPassword: !!st.r[11], locked: lockedFor_(st) };
}
// First visit: the learner chooses a password and a 4–6 digit PIN.
function setup_(d) {
  const st = findLearner_(d.learnerId); if (!st) return { ok: false, error: "no-learner" };
  if (archived_(st)) return { ok: false, error: "archived" };
  if (st.r[4]) return { ok: false, error: "already-set-up" };
  const pin = String(d.pin || ""), pw = String(d.password || "");
  if (!/^\d{4,6}$/.test(pin)) return { ok: false, error: "bad-pin" };
  if (pw.length < PASSWORD_MIN || pw.length > 100) return { ok: false, error: "bad-password" };
  const salt = randomId_(16);
  st.sh.getRange(st.row, 5, 1, 4).setValues([[pinHash_(salt, pin), salt, st.r[6] || new Date(), new Date()]]);
  st.sh.getRange(st.row, 9, 1, 3).setValues([[0, "", "[]"]]);
  st.sh.getRange(st.row, 12, 1, 2).setValues([[pwHash_(salt, pw), ""]]);
  st.r[10] = "[]";
  return { ok: true, name: clean_(st.r[1]), token: newSession_(st, !!d.remember) };
}
// Personal link + PIN.
function login_(d) {
  const st = findLearner_(d.learnerId); if (!st) return { ok: false, error: "no-learner" };
  if (archived_(st)) return { ok: false, error: "archived" };
  if (!st.r[4]) return { ok: false, error: "not-set-up" };
  const mins = lockedFor_(st); if (mins) return { ok: false, error: "locked", minutes: mins };
  if (pinHash_(String(st.r[5]), String(d.pin || "")) !== String(st.r[4])) {
    const locked = wrongTry_(st); if (locked) return locked;
    return { ok: false, error: "wrong-pin", triesLeft: MAX_TRIES - (Number(st.r[8]) || 0) - 1 };
  }
  const t = temp_(st.r); if (t && t.exp < Date.now()) return { ok: false, error: "temp-expired" };
  st.sh.getRange(st.row, 9, 1, 2).setValues([[0, ""]]);
  return { ok: true, name: clean_(st.r[1]), token: newSession_(st, !!d.remember), mustChange: mustChange_(st.r) };
}
// The sign-in page: first name + password + PIN (no personal link needed).
function loginName_(d) {
  const name = String(d.name || "").trim().toLowerCase(), pw = String(d.password || ""), pin = String(d.pin || "");
  if (!name || !pw || !pin) return { ok: false, error: "no-match" };
  const sh = learners_(), rows = rows_(sh), now = Date.now();
  const cands = [];
  for (let i = 0; i < rows.length; i++) if (clean_(rows[i][1]).trim().toLowerCase() === name && rows[i][4] && rows[i][11]) cands.push({ sh: sh, row: i + 2, r: rows[i] });
  if (!cands.length) return { ok: false, error: "no-match" };
  const st = cands[0];
  if (archived_(st)) return { ok: false, error: "archived" };
  const mins = lockedFor_(st); if (mins) return { ok: false, error: "locked", minutes: mins };
  const salt = String(st.r[5]);
  if (pinHash_(salt, pin) === String(st.r[4]) && pwHash_(salt, pw) === String(st.r[11])) {
    const t = temp_(st.r);
    if (t && t.exp < now) return { ok: false, error: "temp-expired" };
    st.sh.getRange(st.row, 9, 1, 2).setValues([[0, ""]]);
    return { ok: true, learnerId: clean_(st.r[0]), name: clean_(st.r[1]), token: newSession_(st, !!d.remember), mustChange: mustChange_(st.r) };
  }
  const locked = wrongTry_(st); if (locked) return locked;
  return { ok: false, error: "no-match", triesLeft: MAX_TRIES - (Number(st.r[8]) || 0) - 1 };
}
function logout_(d) {
  const st = checkToken_(d.learnerId, d.token); if (!st) return { ok: true };
  const h = hash_(String(d.token));
  st.sh.getRange(st.row, 11).setValue(JSON.stringify(sessions_(st).filter(function (s) { return s.h !== h; })));
  return { ok: true };
}
// After a temporary sign-in: the learner chooses their own password, then PIN.
function setPassword_(d) {
  const st = checkToken_(d.learnerId, d.token); if (!st) return { ok: false, error: "signed-out" };
  const pw = String(d.password || "");
  if (pw.length < PASSWORD_MIN || pw.length > 100) return { ok: false, error: "bad-password" };
  if (pwHash_(String(st.r[5]), pw) === String(st.r[11])) return { ok: false, error: "same-password" };
  st.sh.getRange(st.row, 12).setValue(pwHash_(String(st.r[5]), pw));
  const t = temp_(st.r);
  if (t && t.pin) { st.sh.getRange(st.row, 13).setValue(JSON.stringify({ pin: true, exp: t.exp, pwDone: true })); return { ok: true, mustChange: "pin" }; }
  st.sh.getRange(st.row, 13).setValue("");
  return { ok: true, mustChange: "" };
}
function changePin_(d) {
  const st = checkToken_(d.learnerId, d.token); if (!st) return { ok: false, error: "signed-out" };
  const pin = String(d.pin || "");
  if (!/^\d{4,6}$/.test(pin)) return { ok: false, error: "bad-pin" };
  if (pinHash_(String(st.r[5]), pin) === String(st.r[4])) return { ok: false, error: "same-pin" };
  st.sh.getRange(st.row, 5).setValue(pinHash_(String(st.r[5]), pin));
  const t = temp_(st.r);
  st.sh.getRange(st.row, 13).setValue(t && !t.pwDone ? JSON.stringify({ pin: false, exp: t.exp }) : "");
  return { ok: true, mustChange: t && !t.pwDone ? "password" : "" };
}

/* ---------- reading data ---------- */
function allAssignments_() {
  return rows_(assignments_()).map(function (r) {
    return { id: clean_(r[0]), learnerId: clean_(r[1]), course: clean_(r[2]), module: clean_(r[3]), due: r[4] ? (dueDate_(r[4]) || date_(r[4]).slice(0, 10)) : "", feedback: clean_(r[5]) === "end" ? "end" : "each", note: clean_(r[6]), created: date_(r[7]) };
  });
}
function answerOut_(r) {
  let answer = null; try { answer = JSON.parse(r[7] || "null"); } catch (e) { answer = clean_(r[7]); }
  return { id: clean_(r[0]), learnerId: clean_(r[1]), course: clean_(r[2]), module: clean_(r[3]), activity: clean_(r[4]), type: clean_(r[5]), outcome: clean_(r[6]),
    answer: answer, auto: clean_(r[8]), status: clean_(r[9]), mark: clean_(r[10]), feedback: clean_(r[11]), submitted: date_(r[12]), marked: date_(r[13]), assignmentId: clean_(r[14]) };
}
function allAnswers_() { return rows_(answers_()).map(answerOut_); }
function allCompletions_() { return rows_(completions_()).map(function (r) { return { learnerId: clean_(r[0]), course: clean_(r[1]), module: clean_(r[2]), completed: date_(r[3]), note: clean_(r[4]) }; }); }
function allQuestions_() {
  return rows_(questions_()).map(function (r) { return { id: clean_(r[0]), learnerId: clean_(r[1]), course: clean_(r[2]), module: clean_(r[3]), question: clean_(r[4]), asked: date_(r[5]), reply: clean_(r[6]), replied: date_(r[7]) }; });
}

/* ---------- web app ---------- */
function doGet() { return json_({ ok: true, service: "SKP Neurodiversity Training" }); }

function doPost(e) {
  let d = {}, a = "";
  try { d = JSON.parse(e.postData.contents); a = String(d.action || ""); }
  catch (err) { problem_("?", "", "Couldn't read the request: " + err); return json_({ ok: false, error: "bad-request" }); }
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    // Learner actions (their own data only)
    if (a === "status") return json_(status_(d));
    if (a === "setup") return json_(setup_(d));
    if (a === "login") return json_(login_(d));
    if (a === "loginName") return json_(loginName_(d));
    if (a === "logout") return json_(logout_(d));
    if (a === "check") return json_(checkToken_(d.learnerId, d.token) ? { ok: true } : { ok: false, error: "signed-out" });
    if (a === "setPassword") return json_(setPassword_(d));
    if (a === "changePin") return json_(changePin_(d));
    if (a === "me") return json_(me_(d));
    if (a === "answer") return json_(saveAnswers_(d));
    if (a === "ask") return json_(ask_(d));
    // Trainer-only actions
    if (!trainer_(d.key)) return json_({ ok: false, error: trainerLocked_() ? "trainer-locked" : "wrong-password" });
    if (a === "data") return json_(data_());
    if (a === "addLearner") return json_(addLearner_(d));
    if (a === "updateLearner") return json_(updateLearner_(d));
    if (a === "resetSignIn") return json_(resetSignIn_(d));
    if (a === "setTemp") return json_(setTemp_(d));
    if (a === "archiveLearner") return json_(archiveLearner_(d));
    if (a === "deleteLearner") return json_(deleteLearner_(d));
    if (a === "setAssignment") return json_(setAssignment_(d));
    if (a === "deleteAssignment") return json_(deleteAssignment_(d));
    if (a === "mark") return json_(mark_(d));
    if (a === "complete") return json_(complete_(d));
    if (a === "reply") return json_(reply_(d));
    if (a === "deleteQuestion") return json_(deleteQuestion_(d));
    return json_({ ok: false, error: "unknown-action" });
  } catch (err) {
    problem_(a, d.learnerId || "", err);
    return json_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}
// Trainer password check, with a lock after 10 wrong tries in 15 minutes.
function trainerLocked_() { try { return Number(CacheService.getScriptCache().get("trainer-wrong") || 0) >= TRAINER_MAX_TRIES; } catch (e) { return false; } }
function trainer_(key) {
  if (TRAINER_PASSWORD === "CHANGE-THIS-PASSWORD") return false;   // never works until you set your own password
  if (trainerLocked_()) return false;
  if (String(key || "") === TRAINER_PASSWORD) return true;
  try { const c = CacheService.getScriptCache(); c.put("trainer-wrong", String(Number(c.get("trainer-wrong") || 0) + 1), LOCK_MINUTES * 60); } catch (e) {}
  return false;
}
function problem_(action, who, err) {
  try {
    sheet_("Problems", ["When", "Action", "Learner", "What went wrong"]).appendRow([new Date(), String(action).slice(0, 40), safe_(who, 60), String(err && err.stack ? err.message || err : err).slice(0, 500)]);
  } catch (e) {}
}
// Run once from the script editor (choose checkSetup, then ▶ Run) to give the script its Google permissions.
function checkSetup() {
  const out = [];
  out.push("Spreadsheet: " + SpreadsheetApp.getActive().getName() + " ✓");
  [learners_, assignments_, answers_, completions_, questions_].forEach(function (f) { out.push("Tab: " + f().getName() + " ✓"); });
  out.push(TRAINER_PASSWORD === "CHANGE-THIS-PASSWORD" ? "⚠️ Set your own password on line 31 before you deploy." : "Password set ✓");
  Logger.log(out.join("\n"));
  return out.join("\n");
}

/* ---------- learner actions ---------- */
function me_(d) {
  const st = checkToken_(d.learnerId, d.token); if (!st) return { ok: false, error: "signed-out" };
  const lid = String(d.learnerId);
  const mine = function (x) { return x.learnerId === lid; };
  return { ok: true, learner: learnerOut_(st.r), mustChange: mustChange_(st.r),
    assignments: allAssignments_().filter(mine), answers: allAnswers_().filter(mine),
    completions: allCompletions_().filter(mine), questions: allQuestions_().filter(mine) };
}
// One or more answers from an activity or a module check. Quick checks arrive already marked ("right"/"wrong");
// written answers and scenarios wait for the trainer.
function saveAnswers_(d) {
  const st = checkToken_(d.learnerId, d.token); if (!st) return { ok: false, error: "signed-out" };
  const list = (Array.isArray(d.answers) ? d.answers : []).slice(0, 60);
  if (!list.length) return { ok: false, error: "no-answers" };
  const sh = answers_(), now = new Date(), ids = [];
  list.forEach(function (x) {
    const type = id_(x.type, 20);
    const needsMarking = type === "reflection" || type === "scenario";
    const auto = needsMarking ? "" : (x.auto === "right" || x.auto === "wrong" ? x.auto : "");
    const aid = randomId_(12); ids.push(aid);
    sh.appendRow([aid, String(d.learnerId), id_(x.course), id_(x.module), id_(x.activity), type, id_(x.outcome),
      safe_(JSON.stringify(x.answer == null ? "" : x.answer), 5000), auto, needsMarking ? "waiting" : "auto", "", "", now, "", id_(x.assignmentId, 20)]);
  });
  return { ok: true, ids: ids };
}
function ask_(d) {
  const st = checkToken_(d.learnerId, d.token); if (!st) return { ok: false, error: "signed-out" };
  const q = String(d.question || "").trim(); if (!q) return { ok: false, error: "no-question" };
  const qid = randomId_(12);
  questions_().appendRow([qid, String(d.learnerId), id_(d.course), id_(d.module), safe_(q, 2000), new Date(), "", ""]);
  return { ok: true, id: qid };
}

/* ---------- trainer actions ---------- */
function data_() {
  return { ok: true, learners: allLearners_(), assignments: allAssignments_(), answers: allAnswers_(), completions: allCompletions_(), questions: allQuestions_() };
}
function group_(g) { return g === "parent" ? "parent" : "organisation"; }
function nameTaken_(name, exceptId) {
  const n = String(name).trim().toLowerCase();
  return rows_(learners_()).some(function (r) { return clean_(r[1]).trim().toLowerCase() === n && String(r[0]) !== String(exceptId || ""); });
}
function addLearner_(d) {
  const name = String(d.name || "").trim().slice(0, 40); if (!name) return { ok: false, error: "no-name" };
  if (nameTaken_(name)) return { ok: false, error: "same-name" };
  const group = group_(d.group), org = group === "parent" ? "" : String(d.organisation || "").trim().slice(0, 80);
  const id = randomId_(12);
  learners_().appendRow([id, safe_(name, 40), group, safe_(org, 80), "", "", new Date(), "", 0, "", "[]", "", "", "", ""]);
  return { ok: true, id: id, name: name };
}
// Rename, change group or organisation, or set the date their course ends (for the delete-by reminder).
function updateLearner_(d) {
  const st = findLearner_(d.learnerId); if (!st) return { ok: false, error: "no-learner" };
  if (d.name != null) {
    const name = String(d.name).trim().slice(0, 40); if (!name) return { ok: false, error: "no-name" };
    if (nameTaken_(name, d.learnerId)) return { ok: false, error: "same-name" };
    st.sh.getRange(st.row, 2).setValue(safe_(name, 40));
  }
  if (d.group != null) {
    const g = group_(d.group);
    st.sh.getRange(st.row, 3).setValue(g);
    if (g === "parent") st.sh.getRange(st.row, 4).setValue("");
  }
  if (d.organisation != null && group_(d.group != null ? d.group : clean_(st.r[2])) !== "parent") st.sh.getRange(st.row, 4).setValue(safe_(String(d.organisation).trim(), 80));
  if (d.courseEnds != null) st.sh.getRange(st.row, 15).setValue(dueDate_(d.courseEnds));
  return { ok: true };
}
// Clears the password and PIN: the learner sets them up again with their personal link.
function resetSignIn_(d) {
  const st = findLearner_(d.learnerId); if (!st) return { ok: false, error: "no-learner" };
  st.sh.getRange(st.row, 5, 1, 9).setValues([["", "", st.r[6], "", 0, "", "[]", "", ""]]);
  return { ok: true };
}
// A temporary password (and PIN if they haven't got one, or if asked) for the sign-in page. Lasts 14 days.
function setTemp_(d) {
  const st = findLearner_(d.learnerId); if (!st) return { ok: false, error: "no-learner" };
  const pw = String(d.password || ""); if (pw.length < PASSWORD_MIN) return { ok: false, error: "bad-password" };
  const newPin = !st.r[4] || !!d.newPin, pin = String(d.pin || "");
  if (newPin && !/^\d{4,6}$/.test(pin)) return { ok: false, error: "bad-pin" };
  const salt = st.r[5] ? String(st.r[5]) : randomId_(16);
  if (newPin) st.sh.getRange(st.row, 5, 1, 4).setValues([[pinHash_(salt, pin), salt, st.r[6] || new Date(), new Date()]]);
  st.sh.getRange(st.row, 9, 1, 2).setValues([[0, ""]]);
  st.sh.getRange(st.row, 12, 1, 2).setValues([[pwHash_(salt, pw), JSON.stringify({ pin: newPin, exp: Date.now() + TEMP_DAYS * 864e5 })]]);
  return { ok: true, newPin: newPin };
}
// Archive (course finished) or restore. Archiving signs them out everywhere; nothing is deleted.
function archiveLearner_(d) {
  const st = findLearner_(d.learnerId); if (!st) return { ok: false, error: "no-learner" };
  if (d.archive === false) { st.sh.getRange(st.row, 14).setValue(""); return { ok: true }; }
  st.sh.getRange(st.row, 14).setValue(new Date());
  st.sh.getRange(st.row, 11).setValue("[]");
  return { ok: true };
}
function deleteRowsWhere_(sh, col, value) {
  const rows = rows_(sh); let n = 0;
  for (let i = rows.length - 1; i >= 0; i--) if (String(rows[i][col]) === String(value)) { sh.deleteRow(i + 2); n++; }
  return n;
}
// Deletes the learner and everything about them (answers, assignments, completions, questions).
function deleteLearner_(d) {
  const lid = String(d.learnerId || ""); if (!lid) return { ok: false, error: "no-learner" };
  const st = findLearner_(lid); if (!st) return { ok: false, error: "no-learner" };
  deleteRowsWhere_(answers_(), 1, lid); deleteRowsWhere_(assignments_(), 1, lid);
  deleteRowsWhere_(completions_(), 0, lid); deleteRowsWhere_(questions_(), 1, lid);
  st.sh.deleteRow(st.row);
  return { ok: true };
}
function setAssignment_(d) {
  const learnerIds = (Array.isArray(d.learnerIds) ? d.learnerIds : [d.learnerId]).map(String).filter(function (x) { return findLearner_(x); });
  if (!learnerIds.length) return { ok: false, error: "no-learner" };
  const course = id_(d.course); if (!course) return { ok: false, error: "no-course" };
  const sh = assignments_(), ids = [];
  learnerIds.forEach(function (lid) {
    const aid = randomId_(10); ids.push(aid);
    sh.appendRow([aid, lid, course, id_(d.module), dueDate_(d.due), d.feedback === "end" ? "end" : "each", safe_(d.note, 300), new Date()]);
  });
  return { ok: true, ids: ids };
}
function deleteAssignment_(d) { return { ok: deleteRowsWhere_(assignments_(), 0, String(d.assignmentId || "")) > 0 }; }
// Mark a written answer: met / partly / not-yet, with feedback the learner sees on their page.
function mark_(d) {
  const sh = answers_(), rows = rows_(sh);
  for (let i = 0; i < rows.length; i++) if (String(rows[i][0]) === String(d.answerId)) {
    const m = MARKS.indexOf(d.mark) >= 0 ? d.mark : "";
    if (!m) return { ok: false, error: "bad-mark" };
    sh.getRange(i + 2, 10, 1, 5).setValues([["marked", m, safe_(d.feedback, 3000), new Date(), rows[i][14]]]);
    return { ok: true };
  }
  return { ok: false, error: "no-answer" };
}
// Mark a module (or the whole course, module "*") complete or not complete. A course completion issues the certificate.
function complete_(d) {
  const lid = String(d.learnerId || ""), course = id_(d.course), mod = d.module === "*" ? "*" : id_(d.module);
  if (!findLearner_(lid)) return { ok: false, error: "no-learner" };
  if (!course || !mod) return { ok: false, error: "no-course" };
  const sh = completions_(), rows = rows_(sh);
  for (let i = rows.length - 1; i >= 0; i--) if (String(rows[i][0]) === lid && clean_(rows[i][1]) === course && clean_(rows[i][2]) === mod) sh.deleteRow(i + 2);
  if (d.done !== false) sh.appendRow([lid, course, mod, new Date(), safe_(d.note, 300)]);
  return { ok: true };
}
function reply_(d) {
  const sh = questions_(), rows = rows_(sh);
  for (let i = 0; i < rows.length; i++) if (String(rows[i][0]) === String(d.questionId)) {
    sh.getRange(i + 2, 7, 1, 2).setValues([[safe_(d.reply, 3000), new Date()]]);
    return { ok: true };
  }
  return { ok: false, error: "no-question" };
}
function deleteQuestion_(d) { return { ok: deleteRowsWhere_(questions_(), 0, String(d.questionId || "")) > 0 }; }
