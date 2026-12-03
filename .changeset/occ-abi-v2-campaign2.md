---
'@4thtech-io/agentlink': patch
---

AgentLink now uses the new proof contracts (campaign 2 on Base Sepolia and Gnosis Chiado): the pay-now proof call, the fee quote and the minimum top-up read use the contracts' new names, and the new contract errors (for example a zero amount or a fee token that is not accepted) are recognised by name. Proofs and receipts are made and checked the same way as before. This is a testnet reset: proofs made on the earlier testnet contracts no longer verify against the new ones, earlier testnet credits are not shown, and receipts still pending on the old contracts won't land. (OCC-ABI-V2-CAMPAIGN2) In this release, proofs on test networks use Base Sepolia; Gnosis Chiado returns in a later update. Adding credits by QR code and withdrawing credits return with Gnosis Chiado in a later update; free test credits still cover proofs. Testers who already received free test credits get new ones on the new contracts within a day.
