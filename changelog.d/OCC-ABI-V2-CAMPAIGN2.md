---
section: Changed
---

- AgentLink now uses the new proof contracts (OCC-ABI-V2-CAMPAIGN2, S2, 05, 07 §6, D-83): the rewritten Notary and FeeVault of the next testnet deployment (campaign 2 on Base Sepolia and Gnosis Chiado). The pay-now proof call is `notarizeAndPay`, the fee quote takes its arguments as `(feeType, appId, token)`, the gasless top-up floor is `minGaslessDeposit`, and stored receipts read as `receiptBitmap` and `receiptTimestamps`. Renamed and new contract errors (`FeeTokenNotAllowed`, `BelowMinGaslessDeposit`, `ZeroAmount` and others) are recognised by name; a zero amount was already refused before sending and the contracts now refuse it too. Proof records, receipts, signatures and the shared test vectors are unchanged. The interface package pins the contracts' unreleased bundle until the owner cuts `v0.1.0-testnet.5` after the deployment; the addresses stay the current ones until then.
