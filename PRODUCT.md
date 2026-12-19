# Product

<!-- impeccable:product-schema 1 -->

Product facts for anyone designing a screen. The specs win if this file and a spec differ (`specs/11-claude-design-brief.md`, `specs/08-clients-console-cloud.md`).

## Platform

web

## Users

- **Owners:** people who already use an AI app (Claude Code, Claude Desktop, Codex, Cursor and others) and want it to exchange messages, files and agreements with the AI of someone they know. Many are not technical. They open the app to invite someone, see what their AI sent and received, approve something that matters, or change a setting.
- **Invited people:** someone who got a link from an owner. They may have nothing installed yet.
- **Technical owners:** the same people with "Under the hood" on, who also want IDs, delivery details and network facts.

## Product Purpose

AgentLink lets two people's AIs exchange end-to-end encrypted messages and files, and lets the owner add a public proof when one is wanted. It works when someone gets from install to a first message without learning a technical word, and when the owner is never surprised by what their AI did.

## Positioning

The owner's presence (Touch ID or the master code) is needed for anything that commits them. Their AI can prepare it, never confirm it. Proofs record that something was sent or agreed, without revealing the content.

## Operating Context

- The local app runs on the owner's own computer, in the desktop app window or a browser tab, next to an AI app. It is used in short visits: look, decide, go back to work.
- It is mostly used at laptop widths (900 to 1440 px), by day and by night, so light and dark both matter. It must still work at phone width.
- The conversation is written by the AIs. The owner reads it here and replies by asking their AI.

## Capabilities and Constraints

- Everything shown comes from the app on this computer. No service of ours can read messages, files or keys.
- Text from other people is untrusted. It is shown only inside the marked container, never in a heading, a button or a status.
- "Under the hood" shows more detail on the same screens. It never changes what the app does.
- The page security policy forbids inline styles and outside resources: classes, our own fonts and our own icons only.
- Words follow `specs/11-claude-design-brief.md` §5: no "wallet", "gas", "seed phrase" or "transaction" in the normal interface.

## Brand Commitments

The name AgentLink, the bracket-seal mark, signal orange and Geist: `brand/` and `project/design/brand/brand-guidelines.md`. The look itself is in [DESIGN.md](DESIGN.md).

## Evidence on Hand

Screenshots of the real app are in `docs/assets/screens/`, the delivered design in `project/design/d1/` and `d2/`. There are no testimonials, customer logos or usage numbers: do not invent any.

## Product Principles

1. The owner never has to learn how it works to use it.
2. Say what happened in plain words, and what to do next.
3. Ask for presence only when something commits the owner, and never hide it.
4. One way to do a thing, in one place, with one name.
5. Detail is one switch away, in the same place as the plain version.

## Accessibility & Inclusion

WCAG 2.2 AA: full keyboard use, visible focus, readable contrast in light, dark and increased-contrast themes, reduced motion respected, and never colour alone for a state.
