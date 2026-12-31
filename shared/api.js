/* SKP Neurodiversity Training – talking to the Google Apps Script, and remembering who is signed in. */
(function () {
  "use strict";
  const KEY = "skpnd-learner", TRAINER_KEY = "skpnd-trainer-key";
  const cfg = () => window.SKPND_CONFIG || {};
  const read = (store) => { try { return JSON.parse(store.getItem(KEY) || "null"); } catch (e) { return null; } };

  async function post(body) {
    const url = cfg().API_URL;
    if (!url) return { ok: false, error: "not-connected" };
    try {
      // text/plain keeps it a "simple" request, which Apps Script web apps accept from any website.
      const r = await fetch(url, { method: "POST", headers: { "content-type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) });
      return await r.json();
    } catch (e) { return { ok: false, error: "offline" }; }
  }

  const ERRORS = {
    "not-connected": "The training site isn't connected yet. Please try again later.",
    offline: "Couldn't reach the training site. Check your internet connection and try again.",
    "signed-out": "You've been signed out. Please sign in again.",
    "no-match": "That name, password and PIN don't match. Check them and try again.",
    "wrong-pin": "That PIN isn't right.",
    locked: "Too many wrong tries. Please wait a few minutes, then try again.",
    archived: "This account has been closed. Please contact your trainer if you need it again.",
    "temp-expired": "That temporary sign-in has run out. Please ask your trainer for a new one.",
    "bad-pin": "Your PIN needs to be 4 to 6 numbers.",
    "bad-password": "Your password needs at least 6 characters.",
    "same-password": "Please choose a different password from the temporary one.",
    "same-pin": "Please choose a different PIN from the temporary one.",
    "no-learner": "This link doesn't match an account. Please check it with your trainer.",
    "already-set-up": "This account is already set up. Please sign in.",
    "same-name": "There's already a learner with that name. Add an initial or a number, for example \"Sam T\".",
    "wrong-password": "That password didn't work.",
    "trainer-locked": "Too many wrong passwords. Please wait 15 minutes.",
  };
  function message(res) {
    if (!res) return ERRORS.offline;
    let m = ERRORS[res.error] || "Something went wrong. Please try again.";
    if (res.error === "locked" && res.minutes) m = `Too many wrong tries. Please wait ${res.minutes} minute${res.minutes === 1 ? "" : "s"}, then try again.`;
    if (res.triesLeft > 0 && res.triesLeft < 3) m += ` ${res.triesLeft} ${res.triesLeft === 1 ? "try" : "tries"} left.`;
    return m;
  }

  const learner = () => read(localStorage) || read(sessionStorage);
  function saveLearner(s, remember) {
    try {
      localStorage.removeItem(KEY); sessionStorage.removeItem(KEY);
      (remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(s));
    } catch (e) {}
  }
  function signOut() {
    const s = learner();
    if (s) post({ action: "logout", learnerId: s.lid, token: s.token });
    try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); localStorage.removeItem("skpnd-me-cache"); } catch (e) {}
  }
  const trainerKey = () => { try { return localStorage.getItem(TRAINER_KEY) || ""; } catch (e) { return ""; } };
  const setTrainerKey = (k) => { try { k ? localStorage.setItem(TRAINER_KEY, k) : localStorage.removeItem(TRAINER_KEY); } catch (e) {} };

  // Answers that couldn't be sent (no internet) wait on this device, and are sent next time.
  const PENDING = "skpnd-pending";
  const pending = () => { try { return JSON.parse(localStorage.getItem(PENDING) || "[]"); } catch (e) { return []; } };
  async function sendAnswers(answers) {
    const s = learner(); if (!s) return { ok: false, error: "signed-out" };
    const r = await post({ action: "answer", learnerId: s.lid, token: s.token, answers });
    if (!r.ok && (r.error === "offline" || r.error === "not-connected")) {
      try { localStorage.setItem(PENDING, JSON.stringify(pending().concat([{ lid: s.lid, answers }]).slice(-20))); } catch (e) {}
      return { ok: false, error: r.error, queued: true };
    }
    return r;
  }
  async function flushPending() {
    const s = learner(), list = pending(); if (!s || !list.length) return;
    const keep = [];
    for (const p of list) {
      if (p.lid !== s.lid) { keep.push(p); continue; }
      const r = await post({ action: "answer", learnerId: s.lid, token: s.token, answers: p.answers });
      if (!r.ok && (r.error === "offline" || r.error === "not-connected")) keep.push(p);
    }
    try { keep.length ? localStorage.setItem(PENDING, JSON.stringify(keep)) : localStorage.removeItem(PENDING); } catch (e) {}
  }

  // Small helpers used by every page.
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtDate = (iso) => { if (!iso) return ""; const d = new Date(iso.length === 10 ? iso + "T12:00:00" : iso); return isNaN(d) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); };

  window.SKPND = Object.assign(window.SKPND || {}, { sendAnswers, flushPending, post, message, learner, saveLearner, signOut, trainerKey, setTrainerKey, esc, fmtDate });
})();
