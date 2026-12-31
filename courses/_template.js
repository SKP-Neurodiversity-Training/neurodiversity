/* SKP Neurodiversity Training – COURSE TEMPLATE
 *
 * Copy this file to courses/<course-id>.js, fill it in, and add the id to courses/index.js.
 * Text can include simple HTML such as <p>, <strong>, <em>, <ul><li>.
 * Ids: lower case letters, numbers and dashes only. Once learners have started, don't change an id
 * (their answers are saved against it). You can change any wording at any time.
 *
 * Course files are public (anyone could read this file on GitHub), so never put anything private here.
 * Write in plain, welcoming language that suits both staff and parent carers.
 */
SKPND.registerCourse({
  id: "course-id",                       // must match the file name
  title: "Course title",
  summary: "One or two sentences about the course, shown on the home page.",
  audience: "Staff and parent carers",
  cpdHours: 2,                           // printed on the certificate
  modules: [
    {
      id: "module-1",
      title: "Module title",
      intro: "<p>What this module is about, and why it matters.</p>",
      keyIdeas: [
        "A key idea, in a sentence or two.",
        "Another key idea.",
      ],
      // A reading or a video (optional). For a video, url is the YouTube (or other) link.
      resource: { type: "video", title: "Video title", url: "https://www.youtube.com/watch?v=…", text: "What to look out for." },
      // More video links for this module (optional).
      videos: [{ title: "Another video", url: "https://…" }],
      // Points for the printable crib sheet (optional: if left out, the key ideas are used).
      crib: ["A short point to remember."],
      // Learning outcomes, as "I can..." statements. Progress shows red, amber and green for each one.
      outcomes: [
        { id: "o1", text: "I can explain …" },
        { id: "o2", text: "I can use …" },
      ],
      // The check. Each activity belongs to one learning outcome (except confidence ratings).
      activities: [
        // Confidence before: the learner rates each outcome from 1 to 4. Not marked.
        { id: "confidence-before", type: "confidence", phase: "before", prompt: "Before you start: how confident do you feel?" },

        // Multiple choice: marked automatically. answer = the number of the right option, counting from 0.
        { id: "q1", type: "mcq", outcome: "o1", prompt: "Question?", options: ["Option A", "Option B", "Option C"], answer: 1,
          explain: "Why B is right (shown as feedback)." },

        // Matching terms to meanings: marked automatically. The meanings are shuffled for the learner.
        { id: "q2", type: "match", outcome: "o1", prompt: "Match each term to its meaning.",
          pairs: [["Term 1", "Meaning 1"], ["Term 2", "Meaning 2"], ["Term 3", "Meaning 3"]], explain: "" },

        // Ordering a process: marked automatically. Write the steps in the right order; they are shuffled for the learner.
        { id: "q3", type: "order", outcome: "o2", prompt: "Put these steps in order.",
          steps: ["First step", "Second step", "Third step"], explain: "" },

        // Scenario: "What would you say or do next?" Comes to the trainer for marking and feedback.
        { id: "q4", type: "scenario", outcome: "o2", scenario: "Describe the situation.", prompt: "What would you say or do next?" },

        // Short written reflection: comes to the trainer for marking and feedback.
        { id: "q5", type: "reflection", outcome: "o2", prompt: "A reflection question.", minWords: 20 },

        // Confidence after.
        { id: "confidence-after", type: "confidence", phase: "after", prompt: "Now: how confident do you feel?" },
      ],
    },
  ],
});
