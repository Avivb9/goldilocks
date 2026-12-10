---
name: Goldilocks
description: Pricing research that ends in a price you can defend, set as an auction catalogue.
colors:
  prussian-950: "#08172a"
  prussian-900: "#0d223a"
  prussian-800: "#132e4c"
  prussian-700: "#1a3b61"
  prussian-50: "#eef3f8"
  gilt: "#d6a73c"
  gilt-bright: "#ecc463"
  gilt-deep: "#8a6414"
  gilt-wash: "#fbf4df"
  porridge: "#a8771b"
  canvas: "#f6f7f9"
  surface: "#ffffff"
  sunken: "#eff1f4"
  line: "#e1e4ea"
  line-strong: "#c6ccd6"
  ink: "#0f1724"
  ink-2: "#2c3647"
  muted: "#4f5a6c"
  faint: "#687284"
typography:
  display:
    fontFamily: "Libre Caslon Display, Georgia, serif"
    fontSize: "clamp(2.75rem, 6vw, 4.5rem)"
    fontWeight: 400
    lineHeight: 1.02
  headline:
    fontFamily: "Libre Caslon Text, Georgia, serif"
    fontSize: "34px"
    fontWeight: 400
    lineHeight: 1.15
  body:
    fontFamily: "Albert Sans Variable, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "Albert Sans Variable, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 600
rounded:
  sm: "3px"
  md: "4px"
  lg: "6px"
components:
  button-primary:
    backgroundColor: "{colors.prussian-800}"
    textColor: "{colors.surface}"
    rounded: "{rounded.sm}"
  button-gilt:
    backgroundColor: "{colors.gilt}"
    textColor: "{colors.prussian-950}"
    rounded: "{rounded.sm}"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.md}"
---

# Design System: Goldilocks

## Overview

**Creative North Star: "The Auction Catalogue"**

Goldilocks treats a price like a lot at a serious auction house. Every study is a lot with a condition report; the acceptable price range is printed as the catalogue's estimate ("Estimate $51–105"), underlined in gilt. Marketing pages read like catalogue plates on a deep Prussian field; the app is a quiet, precise reading room on cool paper where the same gilt marks only the answer.

Density is editorial on Persuade surfaces and calm-operational in the app. Serif voice for anything that is a verdict (titles, estimates, memo headings); a clean grotesque for everything you operate.

**Key Characteristics:**
- Prussian blue as the structural field (marketing header, sidebar, provenance sections, footer).
- Gilt used sparingly as the estimate: range bands on charts, the estimate rule under the headline number, active navigation rule.
- Caslon numerals for prices; tabular grotesque for tables.
- Square-shouldered geometry: 3–6px radii, thin rules, no pills on structural elements.

## Colors

A two-voice palette: Prussian structure and gilt verdict on cool white paper.

### Primary
- **Prussian** (#132e4c, scale #08172a–#eef3f8): primary buttons, the app sidebar, marketing bands, chart lines.

### Secondary
- **Gilt** (#d6a73c; bright #ecc463; deep #8a6414 for text on light): the estimate, the acceptable range band, the active-nav rule, guide progress. Gilt text on white always uses gilt-deep for contrast.

### Neutral
- **Canvas** (#f6f7f9) page ground; **Surface** (#ffffff) cards; **Sunken** (#eff1f4) wells; **Line** (#e1e4ea / #c6ccd6) rules; **Ink** (#0f1724) text, **Muted** (#4f5a6c) secondary text.

### Named Rules
**The Estimate Rule.** Gilt marks the answer and almost nothing else. If gilt appears on more than one element per view besides navigation, one of them is wrong.

## Typography

**Display Font:** Libre Caslon Display (Georgia fallback)
**Title/Number Font:** Libre Caslon Text
**Body Font:** Albert Sans Variable

**Character:** Catalogue serif for verdicts and numbers, a plain modern grotesque for controls; the pairing says "considered, not academic".

### Hierarchy
- **Display** (400, up to 72px, 1.02): landing headline and lot titles.
- **Headline** (400, 34px): app page titles (PageHeader), in Prussian 900.
- **Title** (serif 400, 18–22px): card headers.
- **Body** (400, 15px, 1.55): all UI text; marketing body 17–18px.
- **Label** (600, 12px): form labels, table heads; small caps via `.smallcaps` where the catalogue voice is wanted.

## Layout

Marketing: 1200px container, plates in a two-column grid that collapses to one column under 1024px. App: fixed Prussian sidebar (collapses to a top tab bar on mobile), 16px header, content max ~1240px. Rhythm on an 8px base.

## Elevation & Depth

Mostly flat with tonal layering (canvas → surface → sunken). Shadows are small and cool, used for menus, dialogs and the welcome sheet only.

## Shapes

Small, consistent radii: 3px controls, 4px cards, 6px large panels. Thin 1px rules carry structure; the gilt estimate rule (`.estimate-rule`) is the one decorative line.

## Components

### Buttons
- **Primary:** Prussian 800 fill, white text, 3px radius, `scale(0.97)` on press.
- **Gilt:** gilt fill with Prussian 950 text; reserved for "start" moments in onboarding.
- **Secondary / Ghost:** white with line border; text-only ghost.

### Cards
White surface, 1px line border, 4px radius, serif header.

### Gloss
Dotted gilt underline on a term; hover or focus opens a Prussian tooltip with the plain-language definition. Used for VW terms (range, OPP, IPP) in place.

### Onboarding
`/start` sign-up → welcome sheet (Prussian header, four numbered steps) → persistent "Getting started" card in the sidebar, completed by visiting each step's route.

## Do's and Don'ts

- Do print prices in Caslon with the gilt estimate rule under the main answer.
- Do label sample data as sample.
- Don't use gilt for decoration, gradients, or body text on white (use gilt-deep).
- Don't round structural elements into pills or add hard offset shadows.
- Don't invent customers, testimonials or prices; pricing tiers are placeholders flagged in `src/data/pricing.ts`.
