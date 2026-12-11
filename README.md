# Pencil It In

**Design a 2027 planner that looks like you.** Start from a ready-made planner, describe your year in your own words, or answer a few questions. Then recolor anything. Download it for printing at home or for your iPad, or as a print-ready book for Lulu or Amazon KDP.

Day 10 of my 31-day December build challenge. I write it, Replit hosts it.

**Try it:** https://pencil-it-in.replit.app

![Pencil It In demo](docs/demo.gif)

## The problem

Every December people design planners in Canva or Adobe. You start from a template, drag boxes for an evening, and end up with one page that doesn't link anywhere. The planners people actually want look like a journal: soft colors, handwriting, a habit grid, a reading log, reflection prompts. And they want them on an iPad *and* on paper.

## What it does

- **Four ways to start:** 8 ready-made planners (Reading Year, Job Hunt, Soft Life, Student, Creative, Dark Academia, Family & Festivals, Night Journal), a box where you describe your year, a few tap-to-answer questions, or **a picture**: upload a Pinterest pin or moodboard and the planner takes its colors, fonts and little drawings.
- **Made by others:** anyone can share their design to a gallery, and anyone can start from it. Only the look, words and trackers are shared, never names or goals.
- **Change anything:** 8 themes, 7 colors you can change, 4 font roles from 19 fonts, 3 words for the year, goals, up to 10 habits, up to 8 trackers (reading log, job applications, year in pixels, money, movement, gratitude, watch list, places to go, self-care, or your own columns), 36 monthly reflection prompts, your own questions (on their own pages, and every month if you like), morning, evening and weekly-reset routines, a monthly health log (sleep, water, movement, energy), sticker sheets at the start (one in your theme, plus your own stickers made from any picture you upload), and which pages come in what order.
- **Make any page:** describe a page ("a strength training split with my PRs", "a meal planner with a grocery list") and the AI designs it, once near the front or in every month. Pages from "Describe your year" work the same way.
- **Change it in your words:** "make it autumn colors and add a plant watering tracker" edits just that.
- **Three downloads:**
  - **Print at home:** Letter, A4 or A5, with a white-paper option that saves ink.
  - **iPad:** tappable month tabs and links on every page, for GoodNotes or Notability.
  - **Printed book:** inside pages with bleed and mirrored margins, plus a cover. For KDP the cover is a full wrap with the spine sized to your page count. For Lulu it's a back-and-front cover for a spiral-bound book that lies flat. The page previews the cover and shows the KDP printing cost for your page count.

## How it works

```
browser ──► /api/design ──► Gemini picks from a fixed menu ──► spec (small JSON)
   │                                                            │
   └─ edits the spec ◄──────────────────────────────────────────┘
   │
   └─► /api/pdf ──► PDFKit draws every page from the spec ──► PDF
```

- **The AI never draws.** It only chooses from what the renderer can draw: a theme, colors, fonts, trackers, habits, prompts, and for new pages, a layout made of 9 building blocks (table, checklist, grid, boxes, rating, question, lines, dot grid, calendar). `lib/pagekit.js` checks every block and draws it, so any page someone describes still prints cleanly. Every value is checked and capped before use, so a bad answer or a hand-edited link can't break a PDF.
- **Everything is vector.** Motifs (sprigs, stars, hearts, suns, waves, flowers) are drawn in code, and fonts are embedded, so pages print sharp at any size.
- **The preview is the real PDF.** The server renders one page of each kind and pdf.js draws it in the browser, so what you see is what prints.
- **Your own stickers never leave your browser** except to be drawn into your PDF (and, if you choose "Cut it out with AI", the part you cropped goes to the image model once). For a busy photo, you drag a box around what you want and Gemini's image model redraws it on plain white. The browser then cuts the white away (a flood fill from the edges), crops, and adds a white die-cut edge.
- **The design lives in the link.** The whole spec fits in the URL, so "copy link" shares a design with no account and no database.
- **Gallery:** Replit's key-value Database.
- **Limits:** per-visitor hourly limits on AI designs and downloads, and a daily cap on AI designs.

Built with Node 22 (no framework), PDFKit, pdf.js (in `public/vendor`), Fontsource fonts and Replit. The AI runs on Gemini: through Replit AI Integrations on Replit (billed to Replit credits, no key), or your own `GEMINI_API_KEY` anywhere else.

## Results

| | |
|---|---|
| Pages in a full planner | 103 (cover, goals, vision board, year at a glance, trackers, 12 months with a calendar, habit grid, weekly spreads and reflection, notes) |
| Time to make one | 0.2–0.5 s on the server |
| File size | about 0.9 MB to print, 1.4 MB for iPad |
| Links in the iPad version | every page links to Goals, Year, Trackers, Notes and all 12 months |
| Print-shop check | KDP 6 × 9 interior comes out at 6.125 × 9.25 in with bleed; the 108-page cover at 12.49 × 9.25 in, matching KDP's formula |

## Run it

On Replit: import this repo, add `GEMINI_API_KEY` under Secrets, press Run. To publish, use Deploy → Autoscale.

On Vercel: import the repo (no build settings needed) and add `GEMINI_API_KEY`, plus Upstash's `KV_REST_API_URL` and `KV_REST_API_TOKEN` for the gallery. Setting `FORWARD_TO` to another address (like the Replit app) makes the Vercel link send visitors there instead.

Locally:

```bash
npm install
PLANNER_MOCK_AI=1 npm start   # no key needed: the AI is faked
# or put GEMINI_API_KEY in .env.local and run npm start
```

Open http://localhost:3000.

## What I'd change

- Stickers you can place on pages, drawn in the same vector style.
- Daily pages as an option, for people who journal every day.
- A dated, holiday-aware calendar for each country.
- An "Order a printed copy" button through Lulu's Print API, so people don't have to upload files themselves.
- Let people upload a photo for the vision board page.

## License

MIT
