---
name: Goldilocks
description: Pricing research that ends in a price you can defend. Visual world - Three Bowls.
colors:
  honey: "#ffd447"        # gilt-bright: hero, header, onboarding panels, active nav
  gilt: "#f2a900"         # the just-right band, chart range, featured-card shadow
  gilt-deep: "#8a5a00"
  gilt-wash: "#fff3c4"
  hot: "#e2401c"          # primary CTA, too-expensive curve
  hot-deep: "#b3341a"     # "Just right." accent text (large display only on honey)
  hot-wash: "#ffe4da"
  cold: "#3b6fe0"         # too-cheap curve
  cold-deep: "#2a54b5"
  cold-wash: "#e3ecff"
  ink: "#1b1a33"          # night ink: text, sidebar, featured plan, borders
  ink-2: "#34324f"
  muted: "#55536e"
  faint: "#6b6984"
  canvas: "#fff9ec"
  surface: "#ffffff"
  sunken: "#fbf1da"
  line: "#efe3c8"
  line-strong: "#d9c9a6"
typography:
  display: "Bricolage Grotesque Variable, 700-800, tracking -0.025em to -0.045em"
  body: "Albert Sans Variable, 400-600"
---

# Goldilocks

> **In transition.** A new look, "The Level", is on two screens so far: the landing hero and the study result. Its
> tokens live under `.level` in `src/index.css`. Everything below describes the older look, which the other screens
> still use until the new one is approved.

## The Level

- Ink `#10231C` text. Pine `#14532D` main buttons and logo. Background `#F5F8F6`, surface white, lines `#D5DED9`.
- Vial `#B9E769` marks the accepted range and nothing else. Text on it is always ink.
- Too cheap `#3E6FB0`, too expensive `#B84526`. Always with a word next to the colour.
- One family, Instrument Sans, with tabular figures. 10px corners, 1px borders, no hard shadows.
- The level idea stays in the logo, the price line and the result chart. It is never used in words.

# Three Bowls (older look)

The product finds the price that is not too cheap and not too steep. The design says that literally: three bowls,
cold blue on the left, honey in the middle, hot red on the right. The same three colours run through the Van Westendorp
chart (too cheap blue, too expensive red, the acceptable band in honey), so the landing-page metaphor and the app's
main chart read as one idea.

## Principles

- **Chunky, warm, confident.** 2px ink borders and a hard, offset shadow (`0 4px 0 ink` on buttons, `0 8px 0` on
  featured cards) instead of soft blur shadows. Pills for every button.
- **Honey is the stage, ink is the voice.** Yellow fills the marketing hero, header, onboarding and sign-in panels.
  Night ink carries text, the app sidebar and the featured plan.
- **Hot red is for action.** The primary CTA on marketing and onboarding is a red pill. Inside the app the default
  primary button is ink, so red stays rare.
- **The app stays calm.** Operate surfaces keep white cards on a cream canvas; the brand shows in the honey active-nav
  pill, the chart colours and the welcome modal.

## Signature pieces

- `LevelFigure` (landing hero) replaced the three bowls: one bar with the accepted range marked and a price you can drag, built from the sample study's real curves.
- `LogoMark`: a spirit level in Pine. The inverse version is for dark backgrounds.
- Plan cards are named bowls: Small bowl, Medium bowl, Just right (featured, ink with a honey shadow), Big pot.

## Copy voice

Plain and a little playful: "Taste-test your price", "The porridge is warm", "Pull up a chair". Never invent customers
or numbers; sample figures are labelled as the sample study.

## Accessibility

- Ink on honey and on white is above 12:1. `hot-deep` on honey is used for large display text only.
- The range input has a visible 34px thumb, a focus ring and an `aria-valuetext` with the verdict.
- All motion has a reduced-motion fallback (`.steam`, the spoon glide, `rise`).
