/* SKP Neurodiversity Training – settings shared by every page. */
window.SKPND_CONFIG = {
  // Web app address of the Google Apps Script (see trainer/google-apps-script.js). It ends in /exec.
  // Leave empty "" until the script is deployed: sign-in and saving are switched off until then.
  API_URL: "",
  // How long learner data is kept after a course ends (the portal shows "delete by" reminders).
  RETENTION_MONTHS: 6,
  // Shown on the home page and certificates.
  TRAINER: "Simon Preston BSc. PGCE (QTS) MBA",
  PARTNER: "Worcestershire Parent Carer Forum",
  // Bumped by tools/bump-version.sh; used so course files reload after an update.
  VERSION: "20261231-1",
};
