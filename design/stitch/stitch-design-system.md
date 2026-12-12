<!-- Written by Google Stitch from DESIGN.md (design system asset 6ca2f719ac614e52ad5ae60c0b8cb1cd, project 10677726262488178037), 12 Dec 2026. Unedited. -->

## Brand & Style

This design system evokes "dusk over a flat roof"—the specific, calming evening hour when Pakistani families turn on their air conditioning and evaluate their home energy use. The aesthetic is dark, calm, and intentionally kept below glare to reduce eye strain while processing dense financial and thermal data. 

The visual style merges modern minimalism with utilitarian functionality. It prioritizes clarity, financial legibility, and thermal comfort without unnecessary decoration. The mood is trustworthy, grounding, and pragmatic.

## Layout & Spacing

A structured, fluid grid governs the layout, prioritizing scannability and focused financial comparisons. 

Spacing is anchored on a consistent baseline rhythm using comfortable increments (`space-sm` through `space-xl`). Margins and gutters adapt smoothly across mobile, tablet, and desktop form factors, ensuring touch targets remain spacious and readable without crowding dense building simulation data.

## Elevation & Depth

Depth is conveyed through subtle tonal layering rather than heavy drop shadows, preserving the calm, flat-dusk aesthetic. 

Surfaces step forward using lighter slate tones (`paper` over `plaster`) combined with crisp 1px borders (`line`). Important financial or thermal callouts utilize distinctive 2px `sun` borders over `sun-soft` backgrounds. Focus states are clearly articulated with a high-contrast 3px `shade` ring offset by 2px to ensure absolute accessibility.

## Components

- **Buttons:** Minimum height of 44px. Primary actions use solid `shade` or `sun` fills with high-contrast text. Secondary actions use transparent backgrounds with `line` borders. No arrows or trailing icons are appended.
- **Cards & Panels:** Rendered in `paper` with a 1px `line` border and soft 8-12px rounded corners. Important simulation summaries use `sun-soft` surfaces with a 2px `sun` border.
- **Data Callouts:** Large tabular numbers paired with small muted metadata tags indicating source provenance (SIMULATED or ASSUMPTION).
- **Input Fields:** Clear, bordered containers using `line` with 44px minimum height. Focus states engage the 3px `shade` ring with 2px offset.
- **Chips & Tags:** Pill-shaped elements for data attribution and filters, keeping typography compact and sentence-cased.
- **AI Actions:** Special Gemini actions feature the 2px gradient ring (`#4796e3` → `#9177c7` → `#ca6673`) surrounding a paper-colored pill housing the four-point spark icon.
