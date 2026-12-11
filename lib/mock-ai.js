/** A stand-in for Gemini so the app can be tried without an API key (PLANNER_MOCK_AI=1). */
export async function mockAI(system, parts) {
  const img = parts.find((p) => p.image);
  const all = parts.map((p) => p.text ?? "").join("\n").toLowerCase();
  if (system.startsWith("You design one page")) {
    // A fake page designer: a meal planner or a generic log.
    if (/meal|food|recipe/.test(all))
      return { title: "Meal plan", subtitle: "Plan the week, shop once", repeat: "once", blocks: [
        { type: "table", title: "This week", columns: [{ label: "Day", width: 1 }, { label: "Breakfast", width: 2 }, { label: "Lunch", width: 2 }, { label: "Dinner", width: 2 }], size: "l" },
        { type: "checklist", title: "Groceries", items: [], half: true }, { type: "lines", title: "Recipes to try", half: true } ] };
    return { title: "Spending", subtitle: "Every purchase, big or small", repeat: "monthly", blocks: [
      { type: "boxes", labels: ["Budget", "Spent", "Left"], prefix: "$" },
      { type: "table", columns: [{ label: "Date", width: 1 }, { label: "What", width: 3 }, { label: "Category", width: 2 }, { label: "Amount", width: 1.5 }], size: "fill" },
      { type: "rating", label: "How I did", count: 5 } ] };
  }
  if (img) {
    // A fake "match the picture": a palette picked from the image's size.
    const looks = [
      { theme: "blush", colors: { paper: "#FBF1EC", ink: "#4A3038", accent: "#C9737F", accent2: "#E8B4A0", tint: "#F6E1DA", line: "#EDD6CF", soft: "#9A7F84" }, motif: "flowers", mood: "dreamy, soft florals" },
      { theme: "academia", colors: { paper: "#EFE5D2", ink: "#2A1E16", accent: "#5B6B3A", accent2: "#A8733B", tint: "#E3D6BC", line: "#D2C3A5", soft: "#7B6A57" }, motif: "sprig", mood: "vintage botanical" },
      { theme: "coastal", colors: { paper: "#F3F1EA", ink: "#23343F", accent: "#5D8AA8", accent2: "#E3B778", tint: "#E2EAEC", line: "#D6DEE0", soft: "#6E818C" }, motif: "waves", mood: "summer by the sea" },
    ];
    return looks[img.image.base64.length % looks.length];
  }
  const text = parts.map((p) => p.text ?? "").join("\n").toLowerCase();
  const theme = /pink|cute|soft girl/.test(text) ? "blush" : /dark|academ|library/.test(text) ? "academia" : /minimal|clean|simple/.test(text) ? "minimal" : /ocean|beach|blue/.test(text) ? "coastal" : /retro|70s|orange/.test(text) ? "retro" : /night|stars|moon/.test(text) ? "midnight" : /festive|family|diwali|marigold/.test(text) ? "marigold" : "sage";
  const trackers = [];
  const goals = [];
  const habits = [];
  if (/read|book/.test(text)) {
    const n = Number(text.match(/(\d+)\s*books?/)?.[1]) || 24;
    trackers.push({ type: "reading", target: n });
    goals.push({ goal: `Read ${n} books`, why: "" });
    habits.push("Read 20 pages");
  }
  if (/job|career|interview|apply/.test(text)) {
    trackers.push("jobs");
    goals.push({ goal: "Land a role I'm excited about", why: "" });
    habits.push("Apply to 2 roles", "Reach out to 1 person");
  }
  if (/gym|run|fit|workout|walk/.test(text)) {
    trackers.push("workout");
    habits.push("Move 30 min");
  }
  if (/save|money|budget/.test(text)) trackers.push({ type: "budget", target: "Savings" });
  const pages = {};
  const customPages = [];
  if (/plant/.test(text)) customPages.push({ title: "Plant care", repeat: "monthly", blocks: [{ type: "grid", rows: ["Monstera", "Pothos", "Basil"], columns: "days", cell: "circle", title: "Watered" }, { type: "lines", title: "New leaves and notes" }] });
  if (/spend|expense|budget/.test(text)) pages.spending = true;
  if (/health|fitness|sleep|water/.test(text)) pages.health = true;
  if (/paint|draw|art/.test(text)) trackers.push({ type: "custom", title: "Art log", columns: ["Date", "Piece", "Medium", "Hours"] });
  trackers.push("mood", "gratitude");
  if (habits.length < 3) habits.push("Journal", "Drink water", "Sleep by 11");
  return {
    theme,
    title: /pink/.test(text) ? "Pretty Busy" : "This Is My Year",
    words: ["Begin", "Grow", "Enjoy"],
    quote: "Small steps, every day.",
    goals,
    habits,
    trackers,
    pages,
    customPages,
    prompts: Array.from({ length: 12 }, (_, m) => [`What do I want from month ${m + 1}?`, "What went well?", "What will I try next?"]),
  };
}

/** A stand-in for the sticker drawer: hands back the same picture. */
export async function mockImage(parts) {
  const img = parts.find((p) => p.image);
  await new Promise((r) => setTimeout(r, 400));
  return { mimeType: img.image.mimeType, base64: img.image.base64 };
}
