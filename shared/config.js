/* SKP Neurodiversity Training – settings shared by every page. */
window.SKPND_CONFIG = {
  // Web app address of the Google Apps Script (see trainer/google-apps-script.js). It ends in /exec.
  // Leave empty "" until the script is deployed: sign-in and saving are switched off until then.
  API_URL: "https://script.google.com/macros/s/AKfycbxRg6uYiSN1PfKOdzA7YEFbbOpPPRh_Fc8aZV8zHnksh52Q9KDTUL5oaUoYb83kKvg5DA/exec",
  // How long learner data is kept after a course ends (the portal shows "delete by" reminders).
  RETENTION_MONTHS: 6,
  // Shown on the home page and certificates.
  TRAINER: "Simon Preston BSc. PGCE (QTS) MBA",
  PARTNER: "Worcestershire Parent Carer Forum",
  // Bumped by tools/bump-version.sh; used so course files reload after an update.
  VERSION: "20261231-2",
};
