# @talirezun — sync
**Headline:** 16 Dec: 0.6.0 (first beta) wave 1 built locally, wave 2 (all screens on one design) running.
_Updated 2026-12-16 · claude-code / claude-opus-5-5 · orchestrator_

## Now
- BETA-060: wave 1 built locally (invite links open the app, design system, invite and update fixes, beta label, README); owner approved the look. Wave 2 running: all other screens. Expect most of `apps/local-ui` and `packages/ui` to change. One PR at the end.
- 0.5.21 LIVE: npm latest, GitHub release, signed desktop update. Wiki PR #48 merged. Ask to confirm (D-160) released; contracts unchanged (campaign-2).
- New users start on Base Sepolia; Chiado is back in automatic selection.

## Next
1. Owner relay key steps so the USDC top-up works end to end (staging, then production, then smoke).
2. Shared connection on by default after field use; mainnet items (on-chain spending allowance, signed Mac helper).

## Owner steps
- Test 0.5.20 on his Mac and Windows PC.
- Open owner operations stay with the owner (Submitter pool, production secrets).

## Decisions made (still relevant)
- D-160: agreement flow "Ask to confirm".
- D-159: shared server connection (off by default).
- D-145: desktop apps ship as unsigned early builds until signing is set up.
- npm `latest` and deploy approvals stay with the owner.

## Asks
- None for @denisjazbec.

## Feedback log
- None recorded in this file yet.

## Release history (short)
- 0.5.23 (9 Dec): safer AI-app launch entry (pinned npm settings, full Windows program paths); doctor warnings. PR #883 by Denis.
- 0.5.22 (4 Dec): Add proof on your own messages, Base USDC one-tap top-up (Base test network), credits card with QR, relay limits, dependency updates. PR #880, docs #882, wiki #49.
- 0.5.21 (4 Dec): Ask to confirm, proofs and credits polish, Chiado back on. Wiki #48.
- 0.5.20 (3 Dec): campaign-2 contracts, testnet reset, fresh free credits, Base Sepolia proofs.
- 0.5.19 (23 Nov): Message network wording, shared-connection hardening. PR #869, #870, #871; wiki #46.
- 0.5.18 (23 Nov): shared server connection, off by default. 0.5.17 (22 Nov): new automatic message server.
- 0.5.15 (20 Nov): your own message servers. 0.5.14 (19 Nov): KeyStore record gate.
- 0.5.12 and 0.5.13 (18-19 Nov): delivery confirmation, restore guard, delivery details.
- 0.5.4 to 0.5.11 (14-18 Nov): in-app updates, first run on any computer, first security hardening.
