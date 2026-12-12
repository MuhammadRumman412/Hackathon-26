# Google Stitch in Climate Plot

[Google Stitch](https://stitch.withgoogle.com/) (Google Labs) designed the two new pieces of the results page added on 12 Dec 2026. Stitch was given our own design system first, so its screens match the site and the site's look didn't change.

## How Stitch was used

1. **Design system in.** `DESIGN.md` (this folder) describes the site's real tokens from `frontend/src/index.css`: colours, Archivo type, card shapes, the SIMULATED / ASSUMPTION labels. It was uploaded to the Stitch project with the Stitch MCP server (`upload_design_md`) and turned into a Stitch design system (`create_design_system_from_design_md`). Stitch's own write-up of that system is `stitch-design-system.md`, unedited.
2. **Screens out.** Each new UI state was generated from a text prompt against that design system (`generate_screen_from_text`, desktop), then its HTML and screenshot were downloaded (`download_file`).
3. **Into React.** The Stitch layouts were rebuilt as React components with the site's Tailwind tokens. Comments in the code point back here.

| Stitch screen | Files here | Built into | Why |
|---|---|---|---|
| "Use your own electricity bill panel" | `bill-reading-panel.html`, `bill-reading-panel.png` | `frontend/src/components/BillReader.tsx` (progress while Gemini reads a bill) | Reading a bill took 20-45 s with only "Reading your bill…" on screen |
| "What your next Rs 1 lakh buys" | `next-lakh-swap-card.html`, `next-lakh-swap-card.png` | `frontend/src/pages/Results.tsx` `NextLakh` | The card only listed what a bigger budget adds, not what it drops |

## Stitch project

- Project: "Climate Plot", `projects/10677726262488178037` (private, owner mohsinrumman5@gmail.com), created through the Stitch MCP server
- Design system asset: `assets/6ca2f719ac614e52ad5ae60c0b8cb1cd`
- Screens: `screens/ad491586c9e74a45a74a70debf595b3c` (bill panel), `screens/6d0b2f54ebf04c95b1916c6a019146dd` (next lakh card)
- Access: the remote Stitch MCP server `https://stitch.googleapis.com/mcp`, signed in with Google Cloud OAuth (`gcloud auth`), Stitch API enabled on the event project `gdp-event-vsuzvw`

## Prompts

Bill panel:

> One panel (about 760 px wide) from the Climate Plot results page, on the dark plaster background, not a full page. Panel title "Use your own electricity bill". State shown: Gemini is reading a photo of the family's electricity bill, which takes 10 to 30 seconds. Show a small thumbnail of the bill photo on the left. On the right, three progress steps in order: "Photo made smaller for upload" (done, check mark), "Gemini is reading the units and the amount" (current, subtle animated indicator), "You check the numbers before they are used" (next, muted). Under the steps a quiet line with elapsed time: "12 seconds. Reading a bill usually takes 10 to 30 seconds." A secondary text button "Type the numbers in instead". The Gemini pill button with the gradient ring shows "Reading your bill" and is disabled. Sentence case, no all-caps, follow the design system exactly.

Next lakh card:

> One callout card (about 760 px wide) from the Climate Plot results page, on the dark plaster background, not a full page. Card style: 2 px sun-coloured border on sun-soft background. Title "What your next Rs 1 lakh buys". The content explains a swap, not just an addition: with Rs 1 lakh more, the best plan adds "3 kW rooftop solar" and drops "window sunshades". Show two short rows: "Adds: 3 kW rooftop solar" and "Drops: window sunshades (Rs 92,400)". Then one sentence: "Swapping costs Rs 2.08 lakh more and cuts the bill by another Rs 3,100 a month (Rs 37,200 a year)" with small ASSUMPTION chips after the money numbers, and "another 6.2% of the typical house's electricity" with a SIMULATED chip. Big money figures in the wide heavy number style. Sentence case, no all-caps labels, follow the design system exactly.

The numbers in the prompts are placeholders for layout; the site shows the engine's numbers.
