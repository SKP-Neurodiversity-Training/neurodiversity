# SKP Neurodiversity Training — project brief

## Purpose
A professional online training platform for Simon Preston's social science expertise. Topics are added over time. The first course is "The Language of Neurodiversity". Learners are organisations (their staff) and parent carers, so write in plain, welcoming language that suits both.

## Brand and ownership
- Name: SKP Neurodiversity Training. All course content © Simon Preston.
- WPCF (Worcestershire Parent Carer Forum) is credited as a delivery partner. Show their logo only where they have agreed.
- Colours: the SKP Maths palette from `SKP-Maths-Tuition/GCSE-Maths` `shared/style.css` (navy #014d9d, bar #0b2452, blue #1183c4, orange #ef6014, green #449731, amber #f39a12, background #fbf8f1, text #1d2445), including its dark mode.
- Logo: a simple text logo for now. Simon will supply a logo file later.
- Accessibility: dyslexia-friendly cream background, large clear fonts, works with screen readers.

## Where it lives
- Repo: `SKP-Neurodiversity-Training/neurodiversity`, published with GitHub Pages at https://skp-neurodiversity-training.github.io/neurodiversity/
- Use `SKP-Maths-Tuition/GCSE-Maths` only as the reference design, to read and copy patterns from. Never change it from this project.

## Set up the same way as the maths site
- Static site on GitHub Pages, vanilla JavaScript, no frameworks.
- Google Apps Script web app with a Google Sheet as the backend, in Simon's own Google account. The trainer password lives only in the Apps Script, never in GitHub. Give copy-paste update steps every time the script changes, and say which line the password is on.
- Check passwords and PINs in the Apps Script, never in the browser.
- Learner accounts with a personal link, password and PIN, hashed. Archiving and renaming.
- Learners can be grouped by organisation, or marked as a parent carer, so Simon can filter by group.
- Only Simon has access to the trainer portal. No other trainer or admin logins. The portal shows learners, results, assignments with due dates and filters, questions from learners, and work waiting for feedback.
- An update banner when there is a new version, and buttons that change colour when pressed.
- The portal opens instantly from a saved copy, then updates in the background.
- Test every change against a local pretend Apps Script before pushing.

## Adding courses
Easy to add new courses and modules over time without rebuilding the site. Each course is its own file, following one template.

## Content model
Courses → modules → learning outcomes ("I can..." statements) → activities. Each module has an intro, the key ideas, a reading or video, then a check. Progress shows red, amber and green per learning outcome.

## Activity types
- Multiple-choice knowledge checks
- Scenario questions ("What would you say or do next?")
- Matching terms to meanings
- Ordering a process
- Short written reflections
- Confidence self-assessment, before and after

## Marking and feedback
Quick checks are marked automatically. Written reflections and scenario answers go to Simon in the portal; he marks them and writes feedback, which the learner sees on their page. A module counts as complete only once Simon has marked it. Feedback comes after each question or at the end, chosen per assignment.

## Also include
- CPD certificates (PDF), issued once Simon has marked the course complete. The learner types their preferred name when downloading; it is printed on the PDF and never stored.
- Printable crib sheets per module
- Video links per module
- An "Ask the trainer" button

## Privacy
- Learners give a first name or nickname only, plus organisation or "parent carer". No surnames, emails or other identifying details.
- Never ask parent carers for their child's details. Show a reminder above every written answer not to include names or details about children.
- A privacy page naming Simon Preston as responsible for the data.
- Delete learner data 6 months after a course ends, with "delete by" reminders in the portal.
- Never put personal data in the GitHub repo.

## How Simon works
iPad and laptop. Ask one question at a time when a decision is his. Explain updates simply, with steps. Build one feature at a time, and test it before saying it's done.

## Testing
Before every push: `node --test tests/backend.test.mjs` (Apps Script against the pretend sheet) and `node tests/e2e.mjs` (the whole site in a browser, against `tools/mock-apps-script.mjs`). Keep `trainer/google-apps-script.js` saying CHANGE-THIS-PASSWORD on line 31.
