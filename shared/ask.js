/* SKP Neurodiversity Training – the "Ask the trainer" button. */
(function () {
  "use strict";
  function open(ctx) {
    const s = SKPND.learner();
    let dlg = document.getElementById("ask-dialog");
    if (!dlg) {
      dlg = document.createElement("dialog"); dlg.id = "ask-dialog"; dlg.setAttribute("aria-labelledby", "ask-title");
      document.body.appendChild(dlg);
    }
    dlg.innerHTML = `<h2 id="ask-title">🙋 Ask the trainer</h2>
      ${s ? `<p class="muted small">Your question goes to Simon. You'll see the reply on your page.</p>${SKPND.PRIVACY_NOTE || ""}
      <label class="field">Your question<textarea rows="5" id="ask-text"></textarea></label>
      <p class="error" id="ask-msg" role="alert"></p>
      <div class="row"><button type="button" class="primary" id="ask-send">Send</button><button type="button" id="ask-close">Cancel</button></div>`
      : `<p>Please sign in first, so the reply can come back to you.</p><div class="row"><button type="button" id="ask-close">Close</button></div>`}`;
    dlg.querySelector("#ask-close").onclick = () => dlg.close();
    const send = dlg.querySelector("#ask-send");
    if (send) send.onclick = async () => {
      const q = dlg.querySelector("#ask-text").value.trim(), msg = dlg.querySelector("#ask-msg");
      if (!q) { msg.textContent = "Please type your question."; return; }
      send.disabled = true;
      const r = await SKPND.post({ action: "ask", learnerId: s.lid, token: s.token, course: ctx && ctx.course, module: ctx && ctx.module, question: q });
      send.disabled = false;
      if (!r.ok) { msg.textContent = SKPND.message(r); return; }
      dlg.innerHTML = `<h2 id="ask-title">Question sent ✓</h2><p>Thank you. You'll see the reply on your page.</p><div class="row"><button type="button" class="primary" id="ask-ok">OK</button></div>`;
      dlg.querySelector("#ask-ok").onclick = () => dlg.close();
      if (ctx && ctx.onSent) ctx.onSent();
    };
    dlg.showModal();
    const t = dlg.querySelector("#ask-text"); if (t) t.focus();
  }
  window.SKPND = Object.assign(window.SKPND || {}, { askTrainer: open });
})();
