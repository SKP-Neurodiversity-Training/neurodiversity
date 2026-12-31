/* SKP Neurodiversity Training – the activity types.
 * Each one draws itself into a box and can say what the learner answered, and (for quick checks) whether it's right.
 *   mcq         multiple-choice knowledge check            (marked automatically)
 *   match       matching terms to meanings                 (marked automatically)
 *   order       putting the steps of a process in order    (marked automatically)
 *   scenario    "What would you say or do next?"           (marked by the trainer)
 *   reflection  short written reflection                   (marked by the trainer)
 *   confidence  confidence self-assessment, before / after (not marked)
 */
(function () {
  "use strict";
  const { esc } = window.SKPND;
  const PRIVACY = `<p class="privacy-note" role="note">🔒 Please don't include names, or any details about a child or anyone else who could be identified.</p>`;
  const SCALE = ["Not yet confident", "A little confident", "Quite confident", "Very confident"];
  const words = (s) => (String(s).trim().match(/\S+/g) || []).length;

  function render(act, box, ctx) {
    const seed = `${ctx.learnerId || ""}|${ctx.course}|${ctx.module}|${act.id}`;
    const id = (s) => `act-${act.id}-${s}`;
    let html = "", get = () => null, mark = () => null, problem = () => "";
    const head = (act.scenario ? `<div class="scenario"><strong>Scenario</strong><p>${act.scenario}</p></div>` : "") + `<p class="question" id="${id("q")}">${act.prompt || ""}</p>`;

    if (act.type === "mcq") {
      html = head + `<div class="options" role="radiogroup" aria-labelledby="${id("q")}">` + (act.options || []).map((o, i) =>
        `<label class="option"><input type="radio" name="${id("opt")}" value="${i}"><span>${o}</span></label>`).join("") + "</div>";
      get = () => { const c = box.querySelector(`input[name="${id("opt")}"]:checked`); return c ? Number(c.value) : null; };
      mark = () => (get() === Number(act.answer) ? "right" : "wrong");
      problem = () => (get() == null ? "Please choose an answer." : "");
    } else if (act.type === "match") {
      const pairs = act.pairs || [], order = window.SKPND.shuffle(pairs.map((_, i) => i), seed);
      html = head + `<div class="match">` + pairs.map((p, i) =>
        `<label class="match-row"><span class="term">${p[0]}</span><select data-i="${i}" aria-label="Meaning of ${esc(String(p[0]).replace(/<[^>]+>/g, ""))}"><option value="">Choose a meaning…</option>` +
        order.map((j) => `<option value="${j}">${esc(String(pairs[j][1]).replace(/<[^>]+>/g, ""))}</option>`).join("") + `</select></label>`).join("") + "</div>";
      get = () => [...box.querySelectorAll("select")].map((s) => (s.value === "" ? null : Number(s.value)));
      mark = () => (get().every((v, i) => v === i) ? "right" : "wrong");
      problem = () => (get().some((v) => v == null) ? "Please choose a meaning for every term." : "");
    } else if (act.type === "order") {
      const steps = act.steps || [];
      let cur = window.SKPND.shuffle(steps.map((_, i) => i), seed);
      html = head + `<ol class="order" aria-label="Steps, in your order"></ol><p class="muted small">Use ▲ and ▼ to move a step up or down.</p>`;
      const draw = (focus) => {
        const ol = box.querySelector(".order");
        ol.innerHTML = cur.map((s, k) => `<li><span class="step">${steps[s]}</span><span class="moves">
          <button type="button" class="mini" data-k="${k}" data-d="-1" aria-label="Move up" ${k === 0 ? "disabled" : ""}>▲</button>
          <button type="button" class="mini" data-k="${k}" data-d="1" aria-label="Move down" ${k === cur.length - 1 ? "disabled" : ""}>▼</button></span></li>`).join("");
        ol.querySelectorAll("button").forEach((b) => (b.onclick = () => {
          const k = Number(b.dataset.k), d = Number(b.dataset.d), j = k + d;
          [cur[k], cur[j]] = [cur[j], cur[k]]; draw({ k: j, d });
        }));
        if (focus) { const b = ol.querySelector(`button[data-k="${focus.k}"][data-d="${focus.d}"]`) || ol.querySelector(`button[data-k="${focus.k}"]:not(:disabled)`); if (b) b.focus(); }
      };
      ctx.after = () => draw();
      get = () => cur.slice();
      mark = () => (cur.every((v, i) => v === i) ? "right" : "wrong");
    } else if (act.type === "scenario" || act.type === "reflection") {
      html = head + PRIVACY + `<textarea id="${id("text")}" rows="7" aria-labelledby="${id("q")}" placeholder="Type your answer here"></textarea>` +
        (act.minWords ? `<p class="muted small">At least ${act.minWords} words. <span class="wc" aria-live="polite"></span></p>` : "") +
        `<p class="muted small">Your trainer will read this and send you feedback.</p>`;
      get = () => box.querySelector("textarea").value.trim();
      problem = () => { const v = get(); if (!v) return "Please write your answer."; if (act.minWords && words(v) < act.minWords) return `Please write at least ${act.minWords} words.`; return ""; };
      ctx.after = () => { const t = box.querySelector("textarea"), wc = box.querySelector(".wc"); if (wc) t.oninput = () => (wc.textContent = `${words(t.value)} so far.`); };
    } else if (act.type === "confidence") {
      const outs = ctx.outcomes || [];
      html = head + `<div class="confidence">` + outs.map((o) => `<fieldset><legend>${o.text}</legend><div class="scale">` +
        SCALE.map((s, i) => `<label class="option"><input type="radio" name="${id(o.id)}" value="${i + 1}"><span>${i + 1}. ${s}</span></label>`).join("") + `</div></fieldset>`).join("") + "</div>";
      get = () => { const out = {}; outs.forEach((o) => { const c = box.querySelector(`input[name="${id(o.id)}"]:checked`); out[o.id] = c ? Number(c.value) : null; }); return out; };
      problem = () => (Object.values(get()).some((v) => v == null) ? "Please choose a rating for each statement." : "");
    } else {
      html = `<p class="muted">This activity type (${esc(act.type)}) isn't supported yet.</p>`;
    }
    box.innerHTML = html;
    if (ctx.after) ctx.after();
    return { get, mark: window.SKPND.AUTO.includes(act.type) ? mark : () => null, problem };
  }

  // What the right answer was, for feedback.
  function rightAnswer(act) {
    if (act.type === "mcq") return (act.options || [])[act.answer] || "";
    if (act.type === "match") return "<ul>" + (act.pairs || []).map((p) => `<li><strong>${p[0]}</strong>: ${p[1]}</li>`).join("") + "</ul>";
    if (act.type === "order") return "<ol>" + (act.steps || []).map((s) => `<li>${s}</li>`).join("") + "</ol>";
    return "";
  }
  // A short, readable version of an answer, for the learner's page and the trainer portal.
  function describe(act, answer) {
    if (!act) return esc(typeof answer === "string" ? answer : JSON.stringify(answer));
    if (act.type === "mcq") return esc(String((act.options || [])[answer] ?? "").replace(/<[^>]+>/g, ""));
    if (act.type === "match") return "<ul>" + (act.pairs || []).map((p, i) => `<li>${p[0]} → ${answer && answer[i] != null ? (act.pairs[answer[i]] || [])[1] : "—"}</li>`).join("") + "</ul>";
    if (act.type === "order") return "<ol>" + (answer || []).map((s) => `<li>${(act.steps || [])[s]}</li>`).join("") + "</ol>";
    if (act.type === "confidence") return Object.entries(answer || {}).map(([k, v]) => `${esc(k)}: ${v}/4`).join(", ");
    return `<p class="written">${esc(answer).replace(/\n/g, "<br>")}</p>`;
  }

  window.SKPND = Object.assign(window.SKPND, { renderActivity: render, rightAnswer, describeAnswer: describe, PRIVACY_NOTE: PRIVACY, CONFIDENCE_SCALE: SCALE });
})();
