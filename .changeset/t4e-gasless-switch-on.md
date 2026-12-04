---
'@4thtech-io/chain': patch
'@4thtech-io/submitter': patch
---

M3-4b-t-T4-e: Add credits with USDC on Base. The gasless top-up switch (`GASLESS_TOPUP_ENABLED`) is on, for Base Sepolia USDC only (`GASLESS_TOPUP_CHAIN_IDS`); Gnosis Chiado is unchanged and the kill switch still clears it when injected off. Automatic network choice is unchanged: a USDC balance at the agent's address never makes a chain look funded or raises the amount to add (`pickChain` and `detectFunding` count it only with the new `topUpFromBalance` option, which no caller sets). The submitter wires the vault's relay ABI and turns the top-up route on in staging; production follows after the owner's staging check.
