# AgentLink — sync board
_Updated 2026-12-16 by @talirezun_

## Area ownership
| Area | Repo / paths | Lead | Review |
|---|---|---|---|
| Everything (default) | `agentlink`, `occ-v2-contracts` | @talirezun | @denisjazbec (feedback; required on S2) |

## Active tasks
| Task | Assignee | Status | Branch / PR | Updated |
|---|---|---|---|---|
| M0-2 Repos, CI, branch protection | @talirezun | in-progress | main pushed; settings pending | 2026-10-12 |
| M0-4 Decide D-11, D-12, D-14 | @talirezun | in-progress | — | 2026-10-12 |
| Orchestrator waves | @talirezun (agents) | in-progress | 0.5.x releases (see rows below); before mainnet: on-chain spending allowance, signed Mac helper | 2026-12-04 |
| 0.5.14 to 0.5.19 (KeyStore gate, own servers, Windows updates, shared connection) | @talirezun (agents) | done 19-23 Nov | all LIVE (npm latest, signed desktop updates); history in talirezun.md | 2026-11-23 |
| 0.5.20 (campaign-2 contracts, testnet reset, fresh free credits) | @talirezun (agents) | done 3 Dec | LIVE; docs #875, wiki #47 | 2026-12-03 |
| 0.5.21 (Ask to confirm, proofs and credits polish, Chiado back on) | @talirezun (agents) | done 4 Dec | LIVE: npm latest 0.5.21, GitHub release v0.5.21, signed desktop update; wiki #48. Next: 0.5.22 (Base USDC one-tap top-up, Add proof on own message) | 2026-12-04 |
| 0.5.22 (Add proof on your own messages, Base USDC one-tap top-up on the Base test network, clearer credits card) | @talirezun (agents) | done 4 Dec | LIVE on npm latest; GitHub release v0.5.22; PR #880, version #881, docs #882, wiki #49. signed desktop update live. Next: owner relay key steps for the top-up | 2026-12-04 |
| 0.5.23 (safer AI-app launch entry; Denis's fix PR #883) | @denisjazbec + @talirezun (agents) | done 9 Dec | LIVE: npm latest 0.5.23, signed desktop update, GitHub release v0.5.23; Fable audit + fix round | 2026-12-09 |
| Cloud agent as 0.7.0 | @talirezun (agents) | ready | groundwork merged (D-131 spec #541, core M2-3a #548); starts after the visual refresh | 2026-10-27 |
| Desktop apps (Mac/Windows, unsigned early builds, D-145) | @talirezun (agents) | in-progress | Touch ID in the app now works on a real Mac (owner tested 12 Nov); next: bring onto the 0.5.0 redesign, release as 0.5.1 | 2026-11-12 |
| BETA-060 first beta: invite links open the app, one design system and one menu, clearer one-use invites, update button fix, simpler docs | @talirezun (agents) | in-progress | `beta060/*` branches, one PR at the end. Paths: `apps/invite`, `apps/desktop` (deep link, updater), `apps/local-ui`, `packages/ui`, `installer`, docs | 2026-12-16 |
| LOCAL-DELIVERY (D-161) own IDs talk locally | @denisjazbec (agents) | in-progress | `local-delivery/spec` | 2026-12-13 |

## Waiting on a decision
| # | Question | Decider | Raised by / when |
|---|---|---|---|
| 1 | Contracts licence (D-11, BUSL-1.1 at mainnet) and product name (D-14). Clients are MIT (D-12, decided) | @talirezun + counsel | foundation pack |
| 2 | Design briefs B-2, B-3, B-9: SUPERSEDED by B-11 v2 (decided 27 Oct, D-135) | @talirezun | orchestrator, 2026-10-22 |
| 3 | e2e-live environment; close #408 (superseded by #414) | @talirezun (owner) | orchestrator, 2026-10-23 |
| 4 | Owner op: Submitter pool (Gnosis faucet low) | @talirezun (owner) | orchestrator, 2026-11-03 |

## Blockers
| Task | Blocked on | Since |
|---|---|---|
