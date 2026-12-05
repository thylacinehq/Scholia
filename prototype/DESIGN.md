# DESIGN.md: web prototype

Working name Scholia. The look is called **Marginalia**.

## The idea in one line

Talk is temporary and knowledge stays, and the interface shows that difference. Chat is set in a plain sans. Anything that has been kept (an accepted answer, a knowledge entry, an AI answer with sources) is set in a reading serif, with a copper margin rule and numbered source marks, like a scholion written in the margin of a book.

That is the one aesthetic risk in this design, and it carries the product's claim. A student should be able to tell at a glance which text they can trust later.

## Sources used

The vault notes `typography-pairings`, `color-palettes`, `layout-patterns` and `design-aesthetics-catalog`. Pulse's layout (workspace rail, sidebar, main panel, thread panel) is the structural reference. Its indigo and slate colours and its system-font stack are not used, because the vault lists both as AI-default tells.

## Type

| Role | Face | Why |
|---|---|---|
| Interface, chat | Manrope 400/500/600/700 | Geometric with human adjustments; the vault pairs it with Newsreader for knowledge bases. |
| Kept knowledge, AI answers, page titles | Newsreader (optical size axis, italic for notes) | Built for screen reading; marks "this stays". |
| Source marks, codes, times | JetBrains Mono 500 | Citation markers like `[2]` and node codes read as references, not prose. |

Scale is Major Third (1.25) on a 15px interface base, because chat is dense. Titles use `clamp()`. Display sizes use line-height 1.1 and tracking -0.02em. Labels in capitals use tracking 0.06em. Reading text is capped at 68ch.

## Colour (OKLCH, warm neutrals)

Adapted from the vault's **Mineral** palette: verdigris and copper are the same metal at different stages of oxidation, which fits a product about knowledge that ages well. All neutrals lean warm (hue 70 to 80) and stay at low chroma.

| Token | Value | Use |
|---|---|---|
| `--paper` | oklch(0.968 0.007 80) | App background |
| `--sheet` | oklch(0.988 0.004 80) | Main reading surface |
| `--sunk` | oklch(0.935 0.010 78) | Sidebar, inputs |
| `--rule` | oklch(0.872 0.012 75) | Hairlines |
| `--ink` | oklch(0.225 0.012 70) | Primary text (15.6:1 on paper) |
| `--ink-2` | oklch(0.445 0.012 65) | Secondary text (6.9:1 on paper, 6.3:1 on sunk) |
| `--ink-3` | oklch(0.510 0.010 65) | Meta text (5.3:1 on paper, 4.8:1 on sunk, its darkest surface) |
| `--verdigris` | oklch(0.495 0.080 178) | Primary action, links, active channel |
| `--verdigris-soft` | oklch(0.925 0.030 178) | Selected rows |
| `--copper` | oklch(0.575 0.120 52) | Kept knowledge, AI, citation marks |
| `--copper-soft` | oklch(0.935 0.035 60) | Knowledge card ground |
| `--rail` | oklch(0.245 0.014 70) | Workspace rail (warm charcoal) |

The 60/30/10 split is paper and sheet at 60, ink and rules at 30, verdigris and copper at 10. No purple anywhere, and no gradients.

**Measured contrast (WCAG, computed from the OKLCH values on 2026-12-05):** verdigris-ink on sheet 9.3:1, copper-ink on sheet 7.5:1, white on verdigris 5.7:1, rail-ink on rail 13.2:1, rail-dim on rail 6.5:1, every source tag on its own ground 5.3 to 5.7:1. White on plain `--copper` is only 4.4:1, so filled badges use `--copper-ink` (7.5:1). Plain `--copper` is for hairlines and marks only, never text.

**Source colours** are quiet tags, not brand logos (we do not use other companies' marks). Each source gets a letter tag and a low-chroma hue:

| Source | Tag | Hue |
|---|---|---|
| WhatsApp | WA | 150 (green) |
| Google Classroom | GC | 85 (amber) |
| Email | EM | 245 (slate blue) |
| College portal / LMS | LMS | 35 (clay) |
| Telegram | TG | 225 (sky) |
| Posted here | none | none |

## Layout

Sidebar plus canvas (vault layout pattern 6), with Pulse's four panes:

- **1024px and up:** rail 68px, sidebar 264px, main panel, and a 400px thread panel that slides in.
- **Below 1024px:** the main panel only. A top bar opens the rail and sidebar as a drawer, a bottom bar holds the five destinations (Home, Spaces, Library, Ask, Explore), and a thread opens as a full sheet.
- Checked in screenshots at 390px and 1440px before any layer is called done.

## Shape and depth

Radius is 6px on controls and 10px on cards, never pill-shaped except avatars. Elevation comes from a hairline rule and a lighter surface, not drop shadows. The thread panel takes one soft shadow because it overlaps the canvas.

## Motion

Things that appear fade in over 180ms and slide up 6px (ease-out). The thread panel slides in over 220ms. No bounce. Under `prefers-reduced-motion` the slide is removed and the fade drops to 1ms.

## Copy

Plain and short. Name the source on every imported item ("via WhatsApp, S5 CSE B"). The AI never claims more than its sources hold; when it has nothing, it says so.

## Not allowed

Inter, Roboto or system-font defaults; indigo or purple; gradient text; cards inside cards; three equal feature cards; bounce animations; brand logos of WhatsApp, Google or Telegram.
