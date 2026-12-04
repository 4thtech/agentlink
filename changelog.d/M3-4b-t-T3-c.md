---
section: Changed
---

- Gasless top-ups on the test service: the hourly limit across all agents now counts only top-ups that pass every check, like the per-agent limit, and a top-up the service could not finish sending (or that got no answer within 30 seconds) no longer uses up either limit. A separate, generous hourly bound (1 000 by default) applies to all requests that reach the service's checks. Testnet only and off by default (M3-4b-t-T3-c, S2, 07 §7).
