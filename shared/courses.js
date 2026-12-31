/* SKP Neurodiversity Training – loading course files, and working out progress (red, amber, green). */
(function () {
  "use strict";
  const ROOT = new URL("../", document.currentScript.src).href;
  const courses = {}, waiting = {};
  const AUTO = ["mcq", "match", "order"], MARKED = ["scenario", "reflection"];

  function registerCourse(c) {
    if (!c || !c.id) return;
    (c.modules || []).forEach((m) => { m.outcomes = m.outcomes || []; m.activities = m.activities || []; m.keyIdeas = m.keyIdeas || []; });
    courses[c.id] = c;
    (waiting[c.id] || []).forEach((f) => f(c)); delete waiting[c.id];
  }
  function loadCourse(id) {
    if (courses[id]) return Promise.resolve(courses[id]);
    if (!/^[a-z0-9-]+$/.test(String(id || ""))) return Promise.resolve(null);
    return new Promise((resolve) => {
      (waiting[id] ||= []).push(resolve);
      const s = document.createElement("script");
      s.src = `${ROOT}courses/${id}.js?v=${encodeURIComponent((window.SKPND_CONFIG || {}).VERSION || "")}`;
      s.onerror = () => { delete waiting[id]; resolve(null); };
      document.head.appendChild(s);
    });
  }
  const list = () => (window.SKPND_COURSES || []).slice();
  const loadAll = () => Promise.all(list().map(loadCourse)).then((cs) => cs.filter(Boolean));
  const getCourse = (id) => courses[id] || null;
  const getModule = (c, mid) => (c && (c.modules || []).find((m) => m.id === mid)) || null;

  // The latest answer to each activity (learners can try again).
  function latest(answers) {
    const out = {};
    (answers || []).forEach((a) => { const k = `${a.course}|${a.module}|${a.activity}`; if (!out[k] || String(a.submitted) >= String(out[k].submitted)) out[k] = a; });
    return out;
  }
  // One answer: green (right / met), amber (partly / waiting for feedback), red (wrong / not yet).
  function answerRag(a) {
    if (!a) return "none";
    if (a.status === "waiting") return "amber";
    if (a.status === "marked") return a.mark === "met" ? "green" : a.mark === "partly" ? "amber" : "red";
    return a.auto === "right" ? "green" : "red";
  }
  const RAG_LABEL = { green: "Green: secure", amber: "Amber: getting there", red: "Red: not yet", none: "Not started" };
  // A learning outcome: green when every activity for it is green, red when nothing for it is done yet
  // (or everything is "not yet"), amber in between.
  function outcomeRag(module, outcomeId, latestMap, courseId) {
    const acts = module.activities.filter((x) => x.outcome === outcomeId && x.type !== "confidence");
    if (!acts.length) return "none";
    const rags = acts.map((x) => answerRag(latestMap[`${courseId}|${module.id}|${x.id}`]));
    if (rags.every((r) => r === "none")) return "none";
    if (rags.every((r) => r === "green")) return "green";
    if (rags.every((r) => r === "red" || r === "none")) return "red";
    return "amber";
  }
  const isComplete = (completions, lid, course, mod) => (completions || []).some((c) => (!lid || c.learnerId === lid) && c.course === course && c.module === mod);
  const ragDot = (r) => `<span class="rag rag-${r}" title="${RAG_LABEL[r]}"><span class="sr">${RAG_LABEL[r]}</span></span>`;

  // Shuffle with a fixed seed, so the same learner sees the same order when they come back.
  function shuffle(arr, seedText) {
    let h = 2166136261; for (const ch of String(seedText)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; const j = h % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    if (a.length > 1 && a.every((x, i) => x === arr[i])) a.push(a.shift());
    return a;
  }

  window.SKPND = Object.assign(window.SKPND || {}, { registerCourse, loadCourse, loadAll, listCourses: list, getCourse, getModule, latest, answerRag, outcomeRag, RAG_LABEL, ragDot, isComplete, shuffle, AUTO, MARKED });
})();
