---
name: Goldilocks
description: Pricing research that ends in a price you can defend. Visual world - The Level.
colors:
  ink: "#10231c"          # text, app sidebar, footer
  ink-2: "#2c4138"
  muted: "#50635a"
  pine: "#14532d"         # main buttons, logo, links
  pine-deep: "#0f4023"    # hover
  vial: "#b9e769"         # the accepted range, nothing else
  cheap: "#3e6fb0"        # too cheap
  dear: "#b84526"         # too expensive, errors, destructive actions
  canvas: "#f5f8f6"
  surface: "#ffffff"
  line: "#d5ded9"
typography:
  all: "Instrument Sans Variable, tabular figures for prices and counts"
---

# Goldilocks

The product finds the price that is not too low and not too high. The design borrows one object that does the same
job: a spirit level. The bubble sits inside the marks, or it does not.

## Principles

- **One idea, few places.** The level appears in the logo, the price bar on the landing page, the bar in the sample
  recommendation and the result chart. Nowhere else, and never in words.
- **Vial means accepted.** `#b9e769` marks the accepted range and nothing else: not buttons, badges or highlights.
  Text on it is always ink.
- **Never colour alone.** Too cheap (blue) and too expensive (rust) always have a word or a price beside them.
- **Pine is for action.** One pine button per screen, the next step. Everything else is outlined or plain text.
- **Flat and quiet.** 10px corners, 1px borders. The only shadow is on menus and dialogs that float above the page.

## Pieces

- `LogoMark`: the level, in pine. `inverse` is for dark backgrounds.
- `LevelFigure`: the landing hero. One bar, the range marked, a price you can drag. Built from the sample study.
- `MemoSheet` (landing page): the recommendation a study ends in, built from the sample project.
- `AcceptanceChart`: how many people accept each price. The first thing on a result.
- `VWChart`: the four survey curves, under "Show the method".
- `PublicShell`: the frame for pages people open without an account: a shared recommendation, an invite, a closed link.
- `ThreadBox`: comments on one line, right under the line they are about. Finished ones fold to one line. They never print.
- `SpanBar`: a result as a range around “no change”, in pine and ink. It always sits under a sentence that says the same thing.

## Copy voice

Plain, short sentences. Say what happens and what to do next. No theme words in anything a person needs in order to
act. Never invent customers or numbers. Every sample figure is labeled as sample data. "We" is the product, "you" is
the person pricing something.

| Say | Not |
| --- | --- |
| Accepted range | Acceptable price range, PMC to PME |
| Fewest objections | Optimal price point |
| Seen as normal | Indifference price point |
| Ignore extreme answers | Trim outliers |
| Not enough answers yet | Any price from under 50 answers |

The research names appear only under "Show the method" and on the help page.

## Accessibility

- Text is at least 4.5:1 on its background, large text at least 3:1.
- The price slider has a visible focus ring and an `aria-valuetext` that says whether the price is in range.
- Phone navigation shows all five sections at once, with 44px targets.
- Motion is short and has a reduced-motion fallback.
