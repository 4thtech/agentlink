---
name: AgentLink
description: Encrypted, provable exchange between AI agents. A calm, exact tool.
colors:
  signal-orange: "#ff6a1a"
  signal-orange-hover: "#ff8240"
  signal-orange-text: "#ff8a4c"
  signal-orange-tint: "#2b170b"
  canvas: "#0b0c0e"
  surface: "#111316"
  raised: "#171a1e"
  well: "#08090b"
  ink: "#e7e9ec"
  ink-muted: "#a1a9b4"
  ink-subtle: "#8a929d"
  ink-on-accent: "#0b0c0e"
  hairline: "#1e2227"
  border: "#2a2f36"
  border-control: "#68717c"
typography:
  title-1:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 600
    lineHeight: "34px"
    letterSpacing: "-0.02em"
  title-2:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: "28px"
    letterSpacing: "-0.015em"
  title-3:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: "24px"
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
  caption:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: "16px"
  label:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: "16px"
    letterSpacing: "0.06em"
  code:
    fontFamily: "Geist Mono, ui-monospace, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: "20px"
rounded:
  xs: "2px"
  sm: "3px"
  md: "4px"
  lg: "6px"
  xl: "10px"
spacing:
  "1": "2px"
  "2": "4px"
  "3": "8px"
  "4": "12px"
  "5": "16px"
  "6": "20px"
  "7": "24px"
  "8": "32px"
components:
  button-primary:
    backgroundColor: "{colors.signal-orange}"
    textColor: "{colors.ink-on-accent}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "32px"
  button-primary-hover:
    backgroundColor: "{colors.signal-orange-hover}"
  button-secondary:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "32px"
  button-quiet:
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "32px"
  switch-on:
    backgroundColor: "{colors.signal-orange-tint}"
    textColor: "{colors.signal-orange-text}"
    rounded: "{rounded.sm}"
    width: "64px"
    height: "24px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "20px"
---

# Design System: AgentLink

## The rules on one page

Settings › Notifications and Settings › Appearance are the reference look. When in doubt, make it look like those two.

1. **Three kinds of button, one kind of link.** *Primary* (orange) is the one thing a page header, card or dialog is for: at most one in each. *Secondary* (bordered) is every other action. *Quiet* (no border) is for small actions inside a row or a message. Deleting uses the red colour of a secondary button. A *link* (orange, underlined) goes somewhere; it never does something.
2. **The same action looks the same everywhere.** Same words, same kind of button, same order. "Invite someone" (primary) and "Have an invite link?" (secondary) are always that pair, side by side: use `InviteActions`.
3. **On or off is the square switch.** Two to four choices is the choice bar. Nothing else does either job.
4. **A status is a solid chip** with a word in it (and an icon when it helps). Never a dashed box, never a colour on its own. Plain facts ("Dark", "$1.20") are plain text, not chips.
5. **Dashed lines mean one thing:** words that someone else wrote, or a place to drop a file.
6. **No card inside a card.** A card holds rows, separated by a thin line. If something in a card needs its own box, it needs its own section.
7. **One page header:** the title, one sentence, and the page's actions on the right. One per page.
8. **One setting row:** name, one line of explanation, and the control or the status on the right.
9. **Monospace is for IDs, codes, commands and paths.** Everything else, including labels, counts, times and prices, is Geist.
10. **Sizes, spacing and corners come from tokens.** No raw pixel size for type or corners, ever.
11. **"Under the hood" adds lines to the same layout.** It never swaps a list for a table, moves a button or renames anything.
12. **One menu at a time.** In Settings, the settings list takes the place of the app menu, with "Back" on top.

`node tools/check-ui-consistency.mjs` checks what a machine can check. Its list of today's exceptions may only shrink.

| You need | Use (`@4thtech-io/ui`) |
|---|---|
| A page title | `PageHeader` |
| A group of rows or content | `Card` (`rows` for a list of rows) |
| A setting, or a row that opens a page | `SettingRow` |
| On / off | `Switch` (`SwitchTrack` inside another control) |
| 2 to 4 choices | `Segmented` |
| An action | `Button`, or `ButtonLink` when it opens a page |
| A link in text | `Link` |
| A status | `StatusChip` (`tone` with your own words) |
| A message on the page | `Banner` (next to its subject), `PageNotice` (top of the page), `Toast` (just happened) |

## Overview

**Creative North Star: "The instrument panel"**

A quiet, exact tool that sits next to someone's AI app. Graphite surfaces, thin lines, square corners, and one orange that means "this is on" or "press this". The owner visits for a few seconds, sees the state, decides and leaves.

It is dense enough to scan and never decorated. Nothing glows, floats or celebrates. The only loud thing on a screen is the one action it exists for.

**Key Characteristics:**
- One sans family (Geist). Monospace only for things you would copy.
- Flat surfaces separated by thin lines, not shadows.
- Small square corners (3 to 6 px). The switch is square too.
- One accent. Other colours only carry a status.

## Colors

Graphite neutrals with one signal orange. The frontmatter lists the dark theme, the default; light and increased-contrast values are in `packages/ui/src/tokens/tokens.css`. Use the CSS variable (`--al-color-*`), never the hex value.

### Primary
- **Signal orange** (`--al-color-accent-default`): the primary button and the switch's knob.
- **Signal orange, text** (`--al-color-accent-fg`, `--al-color-fg-link`): links, the current menu item, the border and word of anything that is on.
- **Signal orange, tint** (`--al-color-accent-subtle`): the fill behind what is on or current.

### Neutral
- **Canvas, surface, raised, well:** the page, a card, a control, and the sunken track of inputs, switches and choice bars.
- **Ink, muted, subtle:** text, secondary text, and the quietest readable text (still 4.5:1).
- **Hairline, border, control border:** between rows, around cards, around anything you can operate.

### Named Rules
**The One Orange Rule.** Orange is an action, a link, or "on". It is never decoration and never a warning.

**The Status Rule.** Green, yellow, red, blue and violet appear only with a status word. Violet is only for public proof.

## Typography

**Body and headings:** Geist. **IDs, codes, commands and paths:** Geist Mono. Both ship with the app.

### Hierarchy
- **Title 1** (600, 28/34): the page title, once per page.
- **Title 2** (600, 20/28): a dialog or a card that is the whole point of the page.
- **Title 3** (600, 16/24): a heading inside a page.
- **Body** (400, 14/20): almost everything. Prose stays under 72 characters a line.
- **Body small** (400, 13/18) and **Caption** (400, 12/16): explanations, times and details.
- **Label** (500, 11/16, capitals): the name of a group of rows. Not above a title.
- **Code** (400, 13/20, Geist Mono): see rule 9.

Use the `.al-text-*` classes. A CSS rule that needs a size uses `var(--al-text-*-size)`.

## Layout

- A top bar across the window, one menu on the left (64 px collapsed, 240 px open), the page, a status bar.
- A page is one column, at most 760 px wide. A page with a technical table may grow to 1040 px Under the hood; the order stays the same.
- Spacing: 4 to 8 px inside a control, 12 to 16 px inside a row, 20 px between blocks, 32 px before a new section.
- At 600 px and under, the menu becomes a bar that opens as a sheet, and a row's control moves under its text.

## Elevation & Depth

Flat. A card is a surface colour and a 1 px border, with no shadow. Shadows are only for things that really are above the page: menus (`--al-shadow-3`), sheets and dialogs (`--al-shadow-4`).

## Shapes

Square and small. These are the only corners:

| Token | Size | For |
|---|---|---|
| `--al-radius-xs` | 2 px | a part inside a control: the switch's knob, the chosen choice, a key |
| `--al-radius-sm` | 3 px | switches, choice bars, status chips, menu rows |
| `--al-radius-md` | 4 px | buttons, inputs, banners, message boxes |
| `--al-radius-lg` | 6 px | cards and menus |
| `--al-radius-xl` | 10 px | sheets and dialogs, the only things above the page |
| `--al-radius-full` | round | people, IDs and dots; the ID button in the top bar |

No pill-shaped status or button. No bar down one side of a box.

## Components

### Buttons
Plain and exact. 32 px high, 28 px in a row, 44 px for approvals and touch. Verb first ("Save a recovery kit"). Hover darkens or lightens the fill; focus is a 2 px orange ring, the same on every control and every field; disabled loses its fill and keeps readable text (4.5:1), with the reason next to it.

### Actions on a message
The line above a message says who and when, with its actions at the right end. What happened to it (Sent, Proof recorded) is the line below. With a mouse, only the last message shows its actions; the others show theirs on hover and keyboard focus. Things you do to the whole conversation (select messages, write something new to confirm) are in the person's ⋯ menu.

### Switch
A square track with a square knob and the word On or Off inside. On: orange tint, orange border, orange knob. It applies at once. The word is part of the control, so colour is never the only sign.

### Choice bar (`Segmented`)
The switch's sibling: the same track, the same control border, and the chosen option drawn as the switch is when on (orange tint, orange border, a check). Arrow keys move the choice.

### Status chip
A solid fill and border in the status colour with a word, 22 px high. It is not a button and never looks like one.

### Card and setting row
A card is one level: a group name above it, then rows. A setting row keeps the name and the explanation on the left and one control on the right. A row that opens a page is a link as a whole, with a status and an arrow.

### Banner
A status fill with an icon, one or two sentences and at most one action. See `project/design/notices.md` for which notice to use when.

### Navigation
The current page has the orange tint and orange text. Collapsed, the menu shows icons with their names as tooltips. In Settings the menu shows the settings, with "Back" to where you were.

### Someone else's words
The dashed container with its label is a security control, not a style. Never restyle it into a normal message.

## Do's and Don'ts

### Do:
- **Do** start from a component in the table above. If it almost fits, extend it there.
- **Do** check a screen in dark, light and increased contrast, with Under the hood on and off, at 1280 and 900 px.
- **Do** put one sentence of help where the question comes up, not in a box at the top.

### Don't:
- **Don't** add a new button, switch, link or card class in a page.
- **Don't** show the same action twice on one screen.
- **Don't** use a dashed border for "waiting" or "not set up". Use a chip with the word.
- **Don't** set times, prices, counts or whole lines in monospace.
- **Don't** put an uppercase label above a page title.
