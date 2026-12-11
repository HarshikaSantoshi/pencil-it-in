/**
 * Ready-made planners to start from. Each is a normal spec, so people can
 * recolor or change any page after picking one.
 */
export const PRESETS = [
  {
    id: "reader",
    name: "The Reading Year",
    blurb: "A book goal you can color in, a reading habit, and a watch list.",
    spec: {
      theme: "blush", title: "Booked & Busy", words: ["Read", "Wonder", "Slow down"], quote: "One more chapter.",
      habits: ["Read 20 pages", "No phone in bed", "Journal", "Walk"],
      trackers: [{ type: "reading", target: 30 }, "watch", "mood", "gratitude"],
      goals: [{ goal: "Read 30 books", why: "" }, { goal: "Finish a classic", why: "" }],
    },
  },
  {
    id: "jobhunt",
    name: "Job Hunt Year",
    blurb: "Every application in one place, plus habits that keep you going.",
    spec: {
      theme: "minimal", title: "Next Chapter", words: ["Focus", "Apply", "Grow"],
      habits: ["Apply to 2 roles", "Reach out to 1 person", "LeetCode 1 problem", "Update portfolio", "Move 30 min"],
      trackers: ["jobs", { type: "budget", target: "Emergency fund" }, "mood", { type: "custom", title: "Networking", columns: ["Date", "Who", "Where we met", "Follow up"] }],
      goals: [{ goal: "Land a role I'm excited about", why: "" }, { goal: "Build 3 portfolio projects", why: "" }],
    },
  },
  {
    id: "softlife",
    name: "Soft Life",
    blurb: "Gentle routines, movement, self-care and a mood for every day.",
    spec: {
      theme: "sage", title: "Soft & Steady", words: ["Rest", "Nourish", "Bloom"], quote: "Slow is still moving.",
      habits: ["Water", "Stretch", "Sunlight", "Skin care", "In bed by 11"],
      trackers: ["mood", "workout", "selfcare", "gratitude"],
    },
  },
  {
    id: "student",
    name: "Student Year",
    blurb: "Assignments, study hours and a budget that survives the semester.",
    spec: {
      theme: "coastal", title: "Study Season", words: ["Learn", "Show up", "Breathe"],
      habits: ["Study 2 hours", "Review notes", "Sleep 8 hours", "Move"],
      trackers: [{ type: "custom", title: "Assignments", columns: ["Due", "Class", "What", "Done"] }, { type: "custom", title: "Exams", columns: ["Date", "Class", "Topics", "Score"] }, "budget", "mood"],
    },
  },
  {
    id: "creative",
    name: "Creative Year",
    blurb: "Projects, ideas and inspiration, in warm 70s colors.",
    spec: {
      theme: "retro", title: "Make Things", words: ["Create", "Play", "Share"], quote: "Make it before you're ready.",
      habits: ["Make something", "Sketch 10 min", "Post my work", "Go outside"],
      trackers: [{ type: "custom", title: "Projects", columns: ["Started", "Project", "Status", "Shared?"] }, { type: "custom", title: "Ideas", columns: ["Idea", "Why it's fun", "Try by"] }, "mood", "travel"],
    },
  },
  {
    id: "scholar",
    name: "Dark Academia",
    blurb: "Candlelit pages for reading, studying and long letters.",
    spec: {
      theme: "academia", title: "The Year of Study", words: ["Read", "Write", "Think"],
      habits: ["Read 30 pages", "Write 300 words", "Learn a word", "Tea, no phone"],
      trackers: [{ type: "reading", target: 24 }, { type: "custom", title: "Study log", columns: ["Date", "Subject", "Hours", "Notes"] }, "gratitude"],
      pages: { notesStyle: "lined" },
    },
  },
  {
    id: "festive",
    name: "Family & Festivals",
    blurb: "Trips, celebrations, budgets and the people who matter.",
    spec: {
      theme: "marigold", title: "Our Year", words: ["Together", "Celebrate", "Save"],
      habits: ["Call family", "Cook at home", "Save something", "Walk"],
      trackers: ["travel", { type: "budget", target: "Family trip" }, { type: "custom", title: "Birthdays & festivals", columns: ["Date", "Who / what", "Gift / plan"] }, "gratitude"],
    },
  },
  {
    id: "night",
    name: "Night Journal",
    blurb: "A moody, starry journal made for iPad and late thoughts.",
    spec: {
      theme: "midnight", title: "Notes After Dark", words: ["Feel", "Dream", "Let go"], quote: "Write it down, then sleep.",
      habits: ["Journal", "Screens off at 11", "Read", "Breathe"],
      trackers: ["mood", "gratitude", "selfcare"],
      pages: { weekly: false, notes: 12, notesStyle: "lined" },
    },
  },
];
