---
'@4thtech-io/agentlink': patch
---

AgentLink now uses the new proof contracts (campaign 2 on Base Sepolia and Gnosis Chiado): the pay-now proof call, the fee quote and the minimum top-up read use the contracts' new names, and the new contract errors (for example a zero amount or a fee token that is not accepted) are recognised by name. Proof records, receipts and their checks are unchanged (OCC-ABI-V2-CAMPAIGN2).
