# @talirezun — sync
**Headline:** 3 Dec: AgentLink 0.5.20 is live (npm latest, signed desktop update): campaign-2 proof contracts on the test networks, testnet reset, fresh free test credits. Next version in progress: agreement flow "Ask to confirm".
_Updated 2026-12-03 · claude-code / claude-sonnet-5-5 · orchestrator, post-release_

## Now
- 0.5.20 LIVE: npm latest, GitHub release, signed desktop update. Docs PR #875 and wiki PR #47 (with campaign-2 deployments) merged.
- Proofs in 0.5.20 run on Base Sepolia only; Chiado returns in the next version (Chiado campaign-2 smoke passed).
- occ-v2-contracts #33 and #34 merged (Chiado testnet fee override; owner Safe-file tool).
- Next version in progress: agreement flow "Ask to confirm" (D-160, merged as #873), Wave A on branches agree/core, agree/ai-copy (done), agree/credits-ux, agree/chiado-on.

## Next
1. Finish Wave A, then the agreement-flow release.
2. Chiado proofs back on.
3. Shared connection on by default after field use; mainnet items (on-chain spending allowance, signed Mac helper).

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
- 0.5.20 (3 Dec): campaign-2 contracts, testnet reset, fresh free credits, Base Sepolia proofs.
- 0.5.19 (23 Nov): Message network wording, shared-connection hardening. PR #869, #870, #871; wiki #46.
- 0.5.18 (23 Nov): shared server connection, off by default. 0.5.17 (22 Nov): new automatic message server.
- 0.5.15 (20 Nov): your own message servers. 0.5.14 (19 Nov): KeyStore record gate.
- 0.5.12 and 0.5.13 (18-19 Nov): delivery confirmation, restore guard, delivery details.
- 0.5.4 to 0.5.11 (14-18 Nov): in-app updates, first run on any computer, first security hardening.
