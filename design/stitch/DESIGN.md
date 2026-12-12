# Climate Plot design system

Climate Plot tells Pakistani families how to spend money on their house so it stays cooler and the electricity bill drops. The look is "dusk over a flat roof": the evening hours when families switch the AC on. Dark, calm, kept below glare on purpose.

## Colour

| Token | Hex | Use |
|---|---|---|
| plaster | #172129 | page background |
| paper | #1e2a33 | cards, panels |
| ink | #d8dfda | main text |
| ink-soft | #9aa7ad | secondary text |
| line | #33424d | borders, dividers |
| shade | #8fb3d1 | accent: links, selected state, focus ring |
| shade-soft | #24384a | selected card background |
| sun | #e2b45a | money and sunlight highlights, the one warm colour |
| sun-soft | #3d3423 | warm card background |
| alert | #e5897d | errors |

Gemini actions carry the Gemini gradient (#4796e3 → #9177c7 → #ca6673) as a 2 px ring around a paper-coloured pill, with the Gemini four-point spark icon.

## Type

One family: Archivo (variable). Headings use width 118 and -0.01em tracking, bold. Body 16 px, line length under 80 characters. Numbers a family acts on are big, wide and heavy, with tabular figures. Sentence case everywhere. No all-caps labels, no eyebrows, no em dashes, no arrows appended to buttons.

## Shape and spacing

Cards: 8-12 px radius, 1 px `line` border on `paper`. Important callouts: 2 px `sun` border on `sun-soft` at 60% opacity. Buttons and targets at least 44 px tall. Focus ring 3 px `shade`, 2 px offset.

## Labels on numbers

Every number shows where it comes from with a small tag: SIMULATED (from the hourly building simulation) or ASSUMPTION (prices, tariffs). Tags are small rounded chips, not shouted.

## Motion

Sparing. Motion only answers an action or marks progress. Respect reduced motion.
