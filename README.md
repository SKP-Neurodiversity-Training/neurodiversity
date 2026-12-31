# SKP Neurodiversity Training

Online training by Simon Preston, for organisations (their staff) and parent carers. Delivered in partnership with Worcestershire Parent Carer Forum. All course content © Simon Preston.

Live site: https://skp-neurodiversity-training.github.io/neurodiversity/

The site is static (GitHub Pages, plain JavaScript, no frameworks). Learners' accounts, answers and feedback are kept in a private Google Sheet, reached through a Google Apps Script ([trainer/google-apps-script.js](trainer/google-apps-script.js)). No personal data is ever kept in this repository.

## Pages

| Page | What it's for |
|---|---|
| `/` | Home: the courses on the site |
| `me/` | A learner's own page: what to do, progress (red, amber, green per learning outcome), feedback, questions, certificates. Also the sign-in page. |
| `signin/` | Short address that opens the sign-in page |
| `course/?c=…` | A course and its modules |
| `module/?c=…&m=…` | A module: introduction, key ideas, reading or video, then the check |
| `crib/?c=…&m=…` | Printable crib sheet for a module |
| `trainer/` | The trainer portal (Simon only) |
| `privacy/` | Privacy information |

## Connecting the Google Sheet (first time)

1. Make a new Google Sheet in your own Google account, called **SKP Neurodiversity Training – data**.
2. In the sheet: **Extensions → Apps Script**. Delete what's there, and paste in the whole of [trainer/google-apps-script.js](trainer/google-apps-script.js).
3. On **line 31**, change `CHANGE-THIS-PASSWORD` to your own trainer password. Save (💾).
4. In the menu at the top, choose **checkSetup**, then press **▶ Run**, and allow the permissions it asks for.
5. **Deploy → New deployment → ⚙️ → Web app.** Execute as: **Me**. Who has access: **Anyone**. Press **Deploy**.
6. Copy the **Web app URL** (it ends in `/exec`) and paste it into [shared/config.js](shared/config.js) as `API_URL`.
7. Open `trainer/` on the site and sign in with your password.

The password is only ever in the Apps Script, never in this repository: the copy here always says `CHANGE-THIS-PASSWORD`.

## After the Apps Script changes

1. Open the sheet → **Extensions → Apps Script**.
2. Select everything in the script and paste in the new version of [trainer/google-apps-script.js](trainer/google-apps-script.js).
3. Put your password back on **line 31**. Save (💾).
4. **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy.** The web app address stays the same.

## Learners

**In the trainer portal (Learners tab):** type a first name (or nickname) and choose **Staff of an organisation** (with the organisation's name) or **Parent carer**. Send the learner the personal link it makes. Names must be different from each other, because learners sign in with their name (use "Sam T" for a second Sam).

**For the learner:** the first time they open their link, they choose a password and a 4–6 digit PIN. After that they can open the link and type their PIN, or sign in on any device at `signin/` with their first name, password and PIN. "Remember me on this device" is ticked by default (untick it on shared computers).

**In the portal:** copy a learner's link again, **🔑 Temporary sign-in** (makes a temporary password, and PIN if needed, which they must change straight away; it lasts 14 days), **Edit** (rename, change group or organisation, set the date their course ends), **Reset password & PIN** (they set them up again with their link), **Archive** (signs them out everywhere; nothing is deleted) or **Restore**, and **Delete all data**. Buttons that delete or reset need two taps.

The **Show** buttons at the top filter every tab by group: everyone, parent carers, or one organisation.

**Security:** passwords and PINs are checked by the Apps Script, never in the browser, and are stored scrambled (salted SHA-256). Five wrong tries lock an account for 15 minutes. Ten wrong trainer passwords in 15 minutes lock the portal for 15 minutes.

## Assignments, marking and feedback

- **Assignments tab:** tick learners, choose a course (or one module), an optional due date and note, and whether quick questions show feedback **after each question** or **at the end**. Filter by not complete, overdue, due in 7 days, complete or all.
- Multiple choice, matching and ordering are **marked automatically**.
- Scenario answers and written reflections go to **Waiting for feedback**. Choose green (met), amber (partly) or red (not yet), write feedback and save. The learner sees it on their page.
- A module only counts as **complete** once you mark it complete (Waiting for feedback → Ready to mark complete, or the Results tab).
- **Results tab:** a learner's red, amber and green for every learning outcome, their confidence ratings before and after, and every activity. Mark modules complete here, and **mark the whole course complete** to issue the certificate.
- **Questions tab:** "Ask the trainer" questions. Write a reply and the learner sees it on their page.

## Certificates

When a course is marked complete, the learner gets a **Download my certificate** button. They type the name they'd like on it, and a PDF is made on their own device. The name is never sent or saved. Each certificate has a reference that matches the one shown in the portal's Results tab.

## Privacy and deleting data

- Learners give a first name or nickname only, plus their organisation or "parent carer". No surnames, emails or other identifying details. Parent carers are never asked about their child, and every written answer shows a reminder not to include names or details about children.
- Learner data is deleted **6 months after a course ends** (`RETENTION_MONTHS` in [shared/config.js](shared/config.js)). The **Delete by** tab lists every learner's date (6 months after the course end date you set with **Edit**, or after their last activity), with overdue and due-within-30-days highlighted, and a count on the tab.
- The privacy page is [privacy/](privacy/index.html).

## Adding a course

1. Copy [courses/_template.js](courses/_template.js) to `courses/<course-id>.js` (for example `courses/language-of-neurodiversity.js`). The template explains every part.
2. Fill it in: the course, its modules, each module's intro, key ideas, reading or video, extra video links, crib sheet points, learning outcomes ("I can…" statements) and activities.
3. Add the course id to [courses/index.js](courses/index.js).
4. Run `sh tools/bump-version.sh`, then commit and push.

Activity types: `mcq` (multiple choice), `match` (terms to meanings), `order` (steps of a process), `scenario` ("What would you say or do next?"), `reflection` (short written answer) and `confidence` (before and after, rating each outcome 1 to 4). Don't change an id once learners have started (answers are saved against it); wording can change at any time.

Course files are public, so never put anything private in them.

## Updates

Every page checks `version.json`. When a new version is published, open pages show **✨ A new update is ready · Update now**. To publish: `sh tools/bump-version.sh`, then commit and push. Pressed buttons turn orange (and stay orange while something is saving), as on the SKP Maths site.

The trainer portal opens straight away from the copy saved on your device, then updates in the background (and every 2 minutes while it's open).

## Logo

The site uses a text logo for now. To use a logo image, add it as `shared/logo.png` and replace the `<span class="mark">SKP</span>` parts of the pages with an `<img>` (or ask Claude to do it).

## Testing (before every push)

Everything is tested against a local pretend Apps Script, which runs the real `trainer/google-apps-script.js` against an in-memory Google Sheet.

```sh
node --test tests/backend.test.mjs   # the Apps Script on its own
node tests/e2e.mjs           # the whole site in a real browser (needs Playwright and Chrome)
node tools/mock-apps-script.mjs   # try it yourself: http://localhost:8787/neurodiversity/  (trainer password: test-password)
TEST_COURSE=1 node tools/mock-apps-script.mjs   # the same, with a test-only course
```

The test-only course is [tests/fixtures/test-course.js](tests/fixtures/test-course.js). It never appears on the published site.
