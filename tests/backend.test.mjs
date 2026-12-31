// Tests the real Apps Script against the pretend Google Sheet.   node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import { call, resetData, sheetData } from "../tools/mock-apps-script.mjs";

const KEY = "test-password";
const T = (action, d = {}) => call({ action, key: KEY, ...d });

test("trainer password is needed for trainer actions", () => {
  resetData();
  assert.equal(call({ action: "data", key: "nope" }).error, "wrong-password");
  assert.equal(T("data").ok, true);
});

test("learner set-up, sign-in, answers, marking, completion, questions, deletion", () => {
  resetData();
  const add = T("addLearner", { name: "Sam", group: "organisation", organisation: "Treetops" });
  assert.equal(add.ok, true);
  assert.equal(T("addLearner", { name: "sam", group: "parent" }).error, "same-name");
  const p = T("addLearner", { name: "Jo", group: "parent", organisation: "ignored" });
  const lid = add.id;

  assert.equal(call({ action: "status", learnerId: lid }).hasPin, false);
  assert.equal(call({ action: "setup", learnerId: lid, pin: "12", password: "longenough" }).error, "bad-pin");
  const s = call({ action: "setup", learnerId: lid, pin: "4321", password: "longenough" });
  assert.equal(s.ok, true);
  // PIN and password are never stored as typed.
  const row = sheetData("Learners")[1];
  assert.ok(!row.includes("4321") && !row.includes("longenough"));

  const ln = call({ action: "loginName", name: "SAM", password: "longenough", pin: "4321" });
  assert.equal(ln.ok, true); assert.equal(ln.learnerId, lid);
  assert.equal(call({ action: "loginName", name: "Sam", password: "wrong!!", pin: "4321" }).error, "no-match");
  const tok = ln.token;

  const ans = call({ action: "answer", learnerId: lid, token: tok, answers: [
    { course: "c1", module: "m1", activity: "a1", type: "mcq", outcome: "o1", answer: 2, auto: "right" },
    { course: "c1", module: "m1", activity: "a2", type: "reflection", outcome: "o2", answer: "My thoughts" },
  ] });
  assert.equal(ans.ok, true);
  assert.equal(call({ action: "answer", learnerId: lid, token: "bad", answers: [{}] }).error, "signed-out");

  let data = T("data");
  const waiting = data.answers.filter((a) => a.status === "waiting");
  assert.equal(waiting.length, 1);
  assert.equal(data.answers.find((a) => a.type === "mcq").auto, "right");
  assert.equal(data.learners.find((l) => l.id === p.id).organisation, "");

  assert.equal(T("mark", { answerId: waiting[0].id, mark: "met", feedback: "Lovely reflection" }).ok, true);
  assert.equal(T("complete", { learnerId: lid, course: "c1", module: "m1" }).ok, true);
  assert.equal(T("complete", { learnerId: lid, course: "c1", module: "*" }).ok, true);
  assert.equal(T("setAssignment", { learnerIds: [lid, p.id], course: "c1", due: "2027-02-01", feedback: "end" }).ok, true);
  assert.equal(call({ action: "ask", learnerId: lid, token: tok, course: "c1", module: "m1", question: "What does monotropism mean?" }).ok, true);

  const me = call({ action: "me", learnerId: lid, token: tok });
  assert.equal(me.ok, true);
  assert.equal(me.answers.find((a) => a.type === "reflection").feedback, "Lovely reflection");
  assert.equal(me.completions.length, 2);
  assert.equal(me.assignments[0].due, "2027-02-01");
  assert.equal(me.assignments[0].feedback, "end");

  data = T("data");
  assert.equal(T("reply", { questionId: data.questions[0].id, reply: "Good question!" }).ok, true);
  assert.equal(call({ action: "me", learnerId: lid, token: tok }).questions[0].reply, "Good question!");

  // Rename, archive (signs out), restore, delete everything.
  assert.equal(T("updateLearner", { learnerId: lid, name: "Sam T", courseEnds: "2027-03-01" }).ok, true);
  assert.equal(T("data").learners.find((l) => l.id === lid).courseEnds, "2027-03-01");
  assert.equal(T("archiveLearner", { learnerId: lid }).ok, true);
  assert.equal(call({ action: "me", learnerId: lid, token: tok }).error, "signed-out");
  assert.equal(T("archiveLearner", { learnerId: lid, archive: false }).ok, true);
  assert.equal(T("deleteLearner", { learnerId: lid }).ok, true);
  data = T("data");
  assert.equal(data.learners.length, 1);
  assert.equal(data.answers.length + data.completions.length + data.questions.length, 0);
  assert.equal(data.assignments.length, 1);
});

test("wrong PINs lock the account, temporary sign-in forces a change", () => {
  resetData();
  const lid = T("addLearner", { name: "Ali", group: "parent" }).id;
  call({ action: "setup", learnerId: lid, pin: "1111", password: "password1" });
  for (let i = 0; i < 4; i++) assert.equal(call({ action: "login", learnerId: lid, pin: "9999" }).error, "wrong-pin");
  assert.equal(call({ action: "login", learnerId: lid, pin: "9999" }).error, "locked");
  assert.equal(call({ action: "login", learnerId: lid, pin: "1111" }).error, "locked");

  assert.equal(T("setTemp", { learnerId: lid, password: "tiger-cloud-82", pin: "2468", newPin: true }).ok, true);
  const r = call({ action: "loginName", name: "Ali", password: "tiger-cloud-82", pin: "2468" });
  assert.equal(r.ok, true); assert.equal(r.mustChange, "both");
  assert.equal(call({ action: "setPassword", learnerId: lid, token: r.token, password: "my-own-pass" }).mustChange, "pin");
  assert.equal(call({ action: "changePin", learnerId: lid, token: r.token, pin: "1357" }).mustChange, "");
  assert.equal(call({ action: "loginName", name: "Ali", password: "my-own-pass", pin: "1357" }).mustChange, "");
  assert.equal(T("resetSignIn", { learnerId: lid }).ok, true);
  assert.equal(call({ action: "status", learnerId: lid }).hasPin, false);
});

test("text that looks like a formula is stored safely", () => {
  resetData();
  const lid = T("addLearner", { name: "Bea", group: "parent" }).id;
  const tok = call({ action: "setup", learnerId: lid, pin: "1234", password: "password1" }).token;
  call({ action: "ask", learnerId: lid, token: tok, question: "=IMPORTXML(1)" });
  assert.ok(String(sheetData("Questions")[1][4]).startsWith("'"));
  assert.equal(T("data").questions[0].question, "=IMPORTXML(1)");
});
