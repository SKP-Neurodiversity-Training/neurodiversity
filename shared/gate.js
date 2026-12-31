/* SKP Neurodiversity Training – course pages are for signed-in learners (or the trainer, on their own device).
 * Anyone else is sent to the sign-in page, then brought back here afterwards.
 * Note: this is a lock on the website, not on the files themselves (the site is hosted publicly on GitHub Pages),
 * so never put anything private in a course file.
 */
(function () {
  "use strict";
  var ROOT = new URL("../", document.currentScript.src).href;
  var KEY = "skpnd-learner";
  function read(store) { try { return JSON.parse(store.getItem(KEY) || "null"); } catch (e) { return null; } }
  var s = read(window.localStorage) || read(window.sessionStorage);
  var trainer = false; try { trainer = !!localStorage.getItem("skpnd-trainer-key"); } catch (e) {}
  var here = location.pathname + location.search + location.hash;
  function toSignIn() { document.documentElement.style.display = "none"; location.replace(ROOT + "me/?next=" + encodeURIComponent(here)); }
  if (!s && !trainer) return toSignIn();
  if (s && s.mustChange && !trainer) { document.documentElement.style.display = "none"; location.replace(ROOT + "me/"); return; }
  // Every so often, check the sign-in is still valid (for example, the trainer archived the account).
  if (s && !trainer) window.addEventListener("load", function () {
    var cfg = window.SKPND_CONFIG || {}; if (!cfg.API_URL) return;
    var last = 0; try { last = Number(sessionStorage.getItem("skpnd-gate-checked") || 0); } catch (e) {}
    if (Date.now() - last < 10 * 60 * 1000) return;
    fetch(cfg.API_URL, { method: "POST", headers: { "content-type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action: "check", learnerId: s.lid, token: s.token }) })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.ok) { try { sessionStorage.setItem("skpnd-gate-checked", String(Date.now())); } catch (e) {} return; }
        if (d && d.error === "signed-out") { try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch (e) {} toSignIn(); }
      })
      .catch(function () {});
  });
})();
