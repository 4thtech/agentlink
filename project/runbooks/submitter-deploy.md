# RB-19 · Submitter and faucet deploy (owner setup)

## Purpose
Bring the submitter Worker and its testnet credits faucet (`apps/submitter`) live: staging on `workers.dev` for CI and smoke tests, production on `submit.agentlink.4thtech.io` as the testnet beta (D-88). Agents built the pipeline (`.github/workflows/deploy-submitter.yml`, M1-10c); only the owner creates and holds the keys.

## When to use
Once, before the first submitter deploy, and again when a key is rotated, a chain is added (Gnosis Chiado with M1-3j-b) or a wallet runs low. Not for the encrypted drop (`deploy-drop.yml`, M1-27b), except Part E (account-level logging check), which covers the drop too.

## Who runs it
The owner (Tali). Agents never run `wrangler secret put`, never see a key and never approve a deployment (AGENTS.md hard rules, `release-and-deployment.md` §1, §6). Parts A, C and D work in a phone browser; Part B needs a computer with a terminal.

## Preconditions
- The M1-10c PR is merged to `main`.
- `DEPLOY_FREEZE` is empty or `false`: <https://github.com/4thtech/agentlink/settings/variables/actions>.
- The GitHub Environments `staging` and `production` already hold `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from the drop (M1-27b). Workers Scripts access is account-wide, and the production token already has the `4thtech.io` zone permissions a Custom Domain needs, so no new token is required.

## Steps

### OWNER SECTION (phone or browser, except Part B)

Keys are never pasted into GitHub, chat, the sync repo, the Curator or a PR. Every key is generated and piped straight into `wrangler secret put`, so it never appears on screen, in the scrollback or in the clipboard. If you ever copy a key by hand, clear the clipboard right after (macOS: `pbcopy < /dev/null`). Staging and production never share a key, and a faucet key is never a gas key (the Worker refuses that).

**Part A · Check GitHub (2 minutes, phone)**

1. Open <https://github.com/4thtech/agentlink/settings/environments/staging> (on a phone: browser menu → "Desktop site"). Check that the secret `CLOUDFLARE_API_TOKEN` and the variable `CLOUDFLARE_ACCOUNT_ID` are listed. Nothing to add.
2. Open the `production` environment from <https://github.com/4thtech/agentlink/settings/environments>. Check the same two entries. Under "Deployment protection rules", note whether "Required reviewers" is still on: if it is, every production deploy waits for your click (step 18).

**Part B · Create and store the keys (about 15 minutes, at your computer)**

3. Open a terminal in an up-to-date checkout of `main` and go to the submitter:
   ```bash
   git pull && cd apps/submitter && pnpm install
   ```
4. Log in to Cloudflare with your own account (your personal Wrangler login; never used by CI or agents):
   ```bash
   pnpm exec wrangler login
   ```
5. Define a small helper for this shell session. It creates a new wallet, prints **only its address**, pipes the private key straight into `wrangler secret put` and then forgets it:
   ```bash
   newkey() {  # usage: newkey <SECRET_NAME> <staging|production>
     local w; w="$(cast wallet new --json)" || return 1
     printf '%s address: %s\n' "$1 ($2)" "$(jq -r '.data[0].address' <<<"$w")"
     jq -r '.data[0].private_key' <<<"$w" | tr -d '\n' | pnpm exec wrangler secret put "$1" --env "$2" --config wrangler.toml
     unset w
   }
   ```
   It needs Foundry's `cast` and `jq`. After `foundryup`, open a new terminal or run `export PATH="$HOME/.foundry/bin:$PATH"`, otherwise `cast` is not found. The jq paths were verified with Foundry cast 1.8.5, where `cast wallet new --json` prints an envelope: `{"schema_version":…,"success":true,"data":[{"address":"0x…","public_key":"0x…","private_key":"0x…"}],"errors":[],"warnings":[]}`. To re-check after a Foundry upgrade, without creating a real key: `cast wallet new --json | jq -c '.data | map(keys)'` must print `[["address","private_key","public_key"]]` (that wallet is never used). If the field names differ, adjust the two jq paths. The key must be `0x` + 64 **lowercase** hex characters; `cast` prints it that way.
   If `pnpm` is not installed globally, either enable it through corepack (`corepack enable pnpm`; the root `package.json` pins the version) or replace `pnpm exec wrangler` with `npx --yes wrangler@4.149.0` (the `wrangler` devDependency in `apps/submitter/package.json`) in step 4 and in the helper.
6. **Staging gas** wallet. Write down the printed address as "staging gas" (public, needed in Part C):
   ```bash
   newkey SUBMITTER_GAS_KEY_84532 staging
   ```
   The first secret of an environment creates the Worker `agentlink-submitter-staging`. With piped input Wrangler cannot ask, and it uses its default (create). If it stops with an error about a missing Worker instead, tell the orchestrator; do not paste the key by hand.
7. **Staging faucet** wallet. Write down the address as "staging faucet":
   ```bash
   newkey SUBMITTER_FAUCET_KEY_84532 staging
   ```
   The printed address (public, never the key) goes into `apps/submitter/wrangler.toml` as `SUBMITTER_FAUCET_ADDRESS_84532` under `[env.staging.vars]`, in lowercase, through a PR (M1-10b-b). The faucet serves only that wallet. Never commit a key.
8. Staging IP-bucket key (32 random bytes, base64url; no address):
   ```bash
   openssl rand -base64 32 | tr '+/' '-_' | tr -d '=\n' | pnpm exec wrangler secret put SUBMITTER_IP_KEY --env staging --config wrangler.toml
   ```
9. **Production gas** wallet. Write down the address as "production gas". This creates `agentlink-submitter`:
   ```bash
   newkey SUBMITTER_GAS_KEY_84532 production
   ```
10. **Production faucet** wallet. Write down the address as "production faucet":
    ```bash
    newkey SUBMITTER_FAUCET_KEY_84532 production
    ```
    The printed address (public, never the key) goes into `apps/submitter/wrangler.toml` as `SUBMITTER_FAUCET_ADDRESS_84532` under `[env.production.vars]`, in lowercase, through a PR. It must differ from the staging one; CI refuses a shared address. Never commit a key.
11. Production IP-bucket key (a new one, never the staging one):
    ```bash
    openssl rand -base64 32 | tr '+/' '-_' | tr -d '=\n' | pnpm exec wrangler secret put SUBMITTER_IP_KEY --env production --config wrangler.toml
    ```
12. Forget the helper: `unset -f newkey`. No private key was ever printed, so there is nothing to clear from the scrollback.
13. Optional: a keyed RPC provider for production (the shipped public RPCs work without it). Type or paste comma-separated `https://` URLs at the prompt (if you pasted them, clear the clipboard afterwards: `pbcopy < /dev/null`):
    ```bash
    pnpm exec wrangler secret put SUBMITTER_RPC_URLS_84532 --env production --config wrangler.toml
    ```
14. Check the names (values are never shown):
    ```bash
    pnpm exec wrangler secret list --env staging --config wrangler.toml
    pnpm exec wrangler secret list --env production --config wrangler.toml
    ```
    Each must list `SUBMITTER_IP_KEY`, `SUBMITTER_GAS_KEY_84532` and `SUBMITTER_FAUCET_KEY_84532`, and must **not** list `SUBMITTER_CHAINS`, `SUBMITTER_FAUCET_CHAINS` or `SUBMITTER_FAUCET_ADDRESS_84532` (those are reviewed `wrangler.toml` vars; the deploy fails if a secret shadows one).

   *Without a terminal:* a secret can also be added in the Cloudflare dashboard, <https://dash.cloudflare.com/?to=/:account/workers-and-pages> → the Worker → Settings → Variables and Secrets → Add → type **Secret**, once the Worker exists. Creating the keys still needs a computer.

**Part C · Fund the wallets on Base Sepolia (testnet, chain 84532; about 10 minutes, phone)**

All four wallets are on **Base Sepolia only**. Testnet funds have no value; keep the balances low anyway (hot keys).

15. Send testnet funds to the addresses from Part B:

    | Wallet | What | About how much | Why |
    |---|---|---|---|
    | production gas | Base Sepolia ETH | 0.05 ETH | Pays every relayed proof (about 160 000 gas per item, batched) |
    | production faucet | Base Sepolia USDC | 50 USDC or more | Each claim credits an agent $0.50 (0.5 USDC, 5 proofs; M1-10b-e); the default daily cap is 200 claims. Under 20 USDC the faucet reports `low` and the pool alert fails |
    | production faucet | Base Sepolia ETH | 0.02 ETH | Gas for the faucet's own `approve` + `depositFor` per claim |
    | staging gas | Base Sepolia ETH | 0.005 ETH (optional) | The staging smoke never sends a transaction; this only serves later rehearsals |
    | staging faucet | nothing | 0 | The staging smoke never claims |

    Faucets (open in the phone browser, paste the address, pick **Base Sepolia**):
    - ETH: <https://portal.cdp.coinbase.com/products/faucet> or <https://www.alchemy.com/faucets/base-sepolia>.
    - USDC (Circle's testnet USDC, the fee token the Notary accepts): <https://faucet.circle.com/>. It gives a fixed amount per request; repeat until the faucet wallet holds the amount above.
16. Check a balance any time on <https://sepolia.basescan.org/> (search the address), or later in `https://submit.agentlink.4thtech.io/v1/health` (`gasBalance`, in wei; per chain `gas`: `ok` or `low`, and `faucet`: `ok`, `low` or `paused`, or `null` when the chain has no faucet configured; M1-10b-e). The scheduled workflow `Submitter pool` (`.github/workflows/submitter-pool.yml`, every six hours at minute 37, and by manual dispatch) reads the production `/v1/health` (three attempts, 30 seconds apart) and fails when a chain is unavailable, its gas is not `ok`, or its faucet is not `ok` (`low`, `paused`, `off` for `null`, or `unknown`), and GitHub emails you the failure. It is not part of any merge gate and never blocks a deploy. Thresholds per chain are in `apps/submitter/src/config.ts` (`POOL_THRESHOLDS`): on Base Sepolia, gas `low` under 0.0011 ETH (about 1 000 proofs) and faucet `low` under 20 USDC; the faucet is `paused`, and refuses claims, when it cannot cover one grant. Chiado uses the same figures in xDAI until its first transactions are measured.

**Part D · Deploy and approve (phone browser)**

17. Start the pipeline: open <https://github.com/4thtech/agentlink/actions/workflows/deploy-submitter.yml>, tap **Run workflow**, branch `main`, leave "rehearse-rollback" off, tap **Run workflow**. (A later merge that touches the submitter starts it by itself.)
18. If `production` still has a required reviewer (step 2): once `smoke-staging` is green, the run shows **"Review deployments"**. The GitHub mobile app cannot approve environment deployments, so open the run in the phone **browser** (Actions → the run, with "Desktop site" on), tap **Review deployments**, tick **production**, tap **Approve and deploy**. If the reviewer was removed (D-52), production deploys by itself.
19. When the run is green, open <https://submit.agentlink.4thtech.io/v1/health>. Expected: `"ok":true` and chain `84532` with `"available":true`.
20. After a second deploy (any later merge, or step 17 again), rehearse the rollback once for the M1-10c acceptance: step 17 with **rehearse-rollback** ticked. The job `rollback-rehearsal` rolls staging back, checks it and rolls forward.

**Part E · Account-level logging check (phone browser; OPS-PRIV-1, 07 §7, D-109)**

CI reads back each Worker's own settings after every deploy, but its narrow API tokens cannot see account- and zone-level logging. The owner checks these for every relay Worker (`agentlink-submitter`, `agentlink-submitter-staging`, `agentlink-drop`, `agentlink-drop-staging`) now (the drop is already in production), then after any change to the account's logging or analytics setup and at each milestone release (record "account logging checked" in the deploy record, `release-and-deployment.md` §5.2). Menu names are Cloudflare's. Links marked *(unverified)* were not checked against the live dashboard; if one opens the wrong place, follow the menu path next to it.

21. **Account Logpush:** menu path: account home → **Analytics & Logs** → **Logpush**. Link *(unverified)*: <https://dash.cloudflare.com/?to=/:account/logs>. No job uses the **Workers Trace Events** dataset; if one exists for another Worker, its filter must exclude the four Workers above.
22. **Zone Logpush and log exports for `4thtech.io`:** menu path: the `4thtech.io` zone → **Analytics & Logs** → **Logpush**. Link *(unverified)*: <https://dash.cloudflare.com/?to=/:account/:zone/analytics/logs> (pick `4thtech.io`). No **HTTP requests** job (or any other job that records client IPs or URLs) covers `submit.agentlink.4thtech.io` or `drop.agentlink.4thtech.io`; a job for other hostnames must filter these two out.
23. **Workers observability destinations:** menu path: **Workers & Pages** → **Observability** (destinations). Link *(unverified)*: <https://dash.cloudflare.com/?to=/:account/workers-and-pages/observability>. No export destination (OpenTelemetry or other) is set up for logs or traces of these Workers.
24. **Each Worker's settings:** <https://dash.cloudflare.com/?to=/:account/workers-and-pages> → the Worker → **Settings** → **Observability**: Workers Logs off, Traces off, Logpush off, no Tail Workers. (CI checks this too; this is the owner's spot check.)
25. **No live tailing:** never open **Real-time logs** / `wrangler tail` on these Workers, and never use the CI deploy tokens to tail (the permission comes with Workers Scripts Edit, so it cannot be withheld; the workflow tests refuse any `wrangler tail` step). Live tails store nothing but would show requests, IPs and paths to whoever watches.

**Part F · Add Gnosis Chiado (chain 10200; M1-3j-b; laptop, then phone)**

> **Done (2026-10-22).** Steps 26 and 27 are done: the owner set the four Chiado keys in both environments and sent the two faucet addresses. The enabling PR (M1-3j-c) pins them in `wrangler.toml` as `SUBMITTER_FAUCET_ADDRESS_10200`, with `SUBMITTER_CHAINS` and `SUBMITTER_FAUCET_CHAINS` = `"84532,10200"`, the two 10200 names in `SUBMITTER_REQUIRED_SECRETS` and 10200 in `FAUCET_CHAIN_IDS`. Step 28 (fund the wallets) stays with the owner. Step 29 is checked after that PR deploys: production `/v1/health` shows `10200` with `"available":true` before an npm release that routes to Chiado is promoted.

Automatic selection uses exactly the chains the testnet faucet serves (`autoSelectableChains()` in `packages/chain`, gated on `FAUCET_CHAIN_IDS`). Chiado is not routed to until a later reviewed PR adds 10200 to that allowlist, so these steps can run at any time and nothing changes for users until that PR merges. Do them **before** that PR: its deploy waits (skips with "Worker secrets not set") until all four keys exist.

26. Part B steps 3 to 5, then the four Chiado keys, each with its own address (write each one down):
    ```sh
    newkey SUBMITTER_GAS_KEY_10200 staging
    newkey SUBMITTER_FAUCET_KEY_10200 staging
    newkey SUBMITTER_GAS_KEY_10200 production
    newkey SUBMITTER_FAUCET_KEY_10200 production
    ```
    Then step 12 (`unset -f newkey`) and step 14's name check: the two new names are listed in each environment, and `SUBMITTER_FAUCET_ADDRESS_10200`, `SUBMITTER_CHAINS` and `SUBMITTER_FAUCET_CHAINS` are **not** Worker secrets (they are reviewed `wrangler.toml` vars).
27. Send the two **faucet** addresses (staging, production; public) to the orchestrator in chat. They go into `wrangler.toml` as `SUBMITTER_FAUCET_ADDRESS_10200` in the enabling PR, together with `SUBMITTER_CHAINS` and `SUBMITTER_FAUCET_CHAINS` = `"84532,10200"`, the two 10200 names in the workflow's `SUBMITTER_REQUIRED_SECRETS` and 10200 in `FAUCET_CHAIN_IDS`.
28. Fund the production gas and faucet wallets with Chiado test xDAI (the native coin, used for gas and as the fee token, D-46). Use the official Gnosis Chiado faucet; this runbook names no link until one is confirmed. Check balances on <https://gnosis-chiado.blockscout.com/>.
29. After the enabling PR merges and deploys: `https://submit.agentlink.4thtech.io/v1/health` shows chain `10200` with `"available":true`.

**Part G · Gasless top-ups: "Add credits with USDC on Base" (`POST /v1/deposit-authorization`; M3-4b-t-3, M3-4b-t-T4-e; laptop, then phone)**

The route is off while the var `SUBMITTER_DEPOSIT_AUTH_CHAINS` is unset in an environment: it answers 501 `not_available` and nothing else changes. Base Sepolia (84532) is the only chain it accepts. M3-4b-t-T4-e (owner decision, 4 Dec 2026) turns it on: the reviewed PR sets the var for **staging** only and wires the relay ABI; production follows after the staging check (step 35). The app switch (`GASLESS_TOPUP_ENABLED`) ships in the release, so do steps 30 to 37 **before** the release with T4-e is published to npm `latest`: until production is on, a user's "Add" answers "not available right now" and costs one of their five tries that hour.

Names (from `apps/submitter/src/index.ts` and `config.ts`): the Worker secret `SUBMITTER_DEPOSIT_GAS_KEY_84532` (the relay's own gas key, one per environment) and the `wrangler.toml` var `SUBMITTER_DEPOSIT_AUTH_CHAINS`. The relay also uses the environment's existing RPC URLs, fee ceiling and IP-bucket key; nothing else is needed.

30. **Staging relay key** (laptop). Part B steps 3 to 5, then:
    ```bash
    newkey SUBMITTER_DEPOSIT_GAS_KEY_84532 staging
    unset -f newkey
    ```
    Write down the printed address as "staging relay" (public). It is a **new, dedicated** wallet: never the gas key or the faucet key (the relay refuses either and answers 503), never reused in production. Fund it with a little Base Sepolia ETH, about 0.005 ETH (Part C faucets); it pays the network cost of top-ups only. Step 14's name check now also lists `SUBMITTER_DEPOSIT_GAS_KEY_84532`, and must **not** list `SUBMITTER_DEPOSIT_AUTH_CHAINS` (a reviewed var; the deploy fails if a secret shadows it). This secret is optional for the deploy: the workflow does not wait for it, and without it the route answers 503 once it is on.
31. **Merge T4-e** (owner): say "merge" on the T4-e PR in chat once its checks are green and the independent review passed. Merging does not publish anything to users: the release with T4-e reaches npm `latest` only with your approval in step 37. The PR already sets the **staging var** `SUBMITTER_DEPOSIT_AUTH_CHAINS = "84532"` in `[env.staging.vars]` with the default limits (5 top-ups per agent per hour, 20 requests per IP per hour, 200 top-ups and 1 000 checked requests per hour in all). Optional bounded overrides, each in a reviewed PR: `SUBMITTER_DEPOSIT_AUTH_AGENT_REQUESTS_PER_HOUR` (1 to 60), `SUBMITTER_DEPOSIT_AUTH_IP_REQUESTS_PER_HOUR` (1 to 1 000), `SUBMITTER_DEPOSIT_AUTH_REQUESTS_PER_HOUR` (1 to 10 000) and `SUBMITTER_DEPOSIT_AUTH_CHECKS_PER_HOUR` (1 to 100 000); never as Worker secrets (the deploy fails if a secret has one of these names). An invalid value turns the route off (501). To turn it off again, remove the var in a PR.
32. **Staging deploy**: the merge starts the submitter deploy to staging (or run it by dispatch, step 17). Wait for its staging job to be green.
33. **Staging check** (the staging origin is in the run summary, or the repository variable `SUBMITTER_STAGING_URL`):
    ```bash
    curl -sS -X POST "$STAGING/v1/deposit-authorization" -H 'content-type: application/json' -d '{}'
    ```
    Expected `{"status":"failed","error":"bad_request"}` (HTTP 400): the route is on and refuses a malformed body before any chain read. `{"error":"not_available"}` (501) means the var is missing or invalid. Health (`/v1/health`) does not report the relay; the relay key and the ABI are proven by the first real top-up (step 36).
34. **Production relay key** (laptop): as step 30 with `production` (`newkey SUBMITTER_DEPOSIT_GAS_KEY_84532 production`, then `unset -f newkey`); a new wallet, never the staging relay key. Fund it with about 0.01 ETH on Base Sepolia. Write down the address as "production relay".
35. **Production var** (owner go-ahead after step 33): say "turn on production" in chat. An agent opens a reviewed PR that adds `SUBMITTER_DEPOSIT_AUTH_CHAINS = "84532"` to `[env.production.vars]` (with the matching `test/smoke-config.test.ts` expectation); once it merges, it deploys to production after the staging smoke, as every submitter change does. Then `curl -sS -X POST https://submit.agentlink.4thtech.io/v1/deposit-authorization -H 'content-type: application/json' -d '{}'` answers 400 `bad_request`.
36. **End-to-end smoke, against production** (owner-feedback loop, `project/runbooks/owner-feedback-loop.md`): the app sends top-ups only to the shipped production submitter, never to staging, so this real end-to-end test can only run after step 35. Use the unreleased build with T4-e on a temp HOME, never your real `~/.agentlink`. In the app: Proofs → Add credits → the Base option. Copy the shown account and send it $5 to $20 of test USDC from <https://faucet.circle.com/> (Base Sepolia) or MetaMask. Wait for "Arrived", tap **Add**, confirm with Touch ID, and see the credits rise ("Added to credits" only once they have). Also check: under $5 the button stays off ("Send at least … more"); a sixth add in one hour shows the limit copy. A failure shows "isn't available right now. Nothing was taken."; read the "If it fails" entry below.
37. When step 36 is good: approve npm `latest` for the release with T4-e.

Residual (04 §4): Cloudflare, as the infrastructure operator, still sees request metadata, and the zone's Security Events show the IPs of requests a WAF rule blocks (the drop's rate-limit rule). These cannot be turned off and are not logged by us.

### What CI does (for reference)

`deploy-submitter.yml` runs on a merge to `main` that touches the submitter's paths (or by dispatch). It waits for green `ci-gate` and `security-gate` of that commit, bundles once without credentials, then deploys staging (`agentlink-submitter-staging` on `workers.dev`) after checking the Worker secret **names**. `smoke-staging` (no credentials) checks `/v1/health` with every chain available, a simulated notarize on each chain (a fresh agent with no credits and `maxFee` 0: the Notary's simulation reverts, nothing is sent, no gas is spent), and that the faucet refuses a mainnet chain ID. Production (`agentlink-submitter` on `submit.agentlink.4thtech.io`) then deploys the same bytes, is health-checked over HTTP, has its logging settings read back (Logpush, observability, invocation logs, traces, log and trace export destinations, Tail Workers and streaming Tail Workers all off; the drop's workflow does the same, OPS-PRIV-1), and on failure is rolled back with `wrangler rollback` and frozen (`DEPLOY_FREEZE`). A cancellation or step timeout after the production deploy step started is treated like a failure: rollback, then freeze. The run summary holds the deploy record draft.

A green run is not always a deploy. If that commit's CI was cancelled because a newer push replaced it (`ci-green` ends `superseded`), or `deploy-production` finds that `main` has moved on, nothing changes in production and the `catch-up` job dispatches a run for `main`'s head (its summary names it). If the head's own CI failed (a flake), `catch-up` does the same. A scheduled `Deploy reconcile` workflow (`deploy-reconcile.yml`, hourly at minute 23) closes the remaining gap: when a commit since the last production deploy touched the submitter's or the drop's paths, the head's CI is green and no run for the head is in flight, it dispatches the deploy (at most twice per head), and does nothing while `DEPLOY_FREEZE` is `true`. Every dispatched run passes all the gates again, including the `production` approval of step 18.

## Verify
- `https://submit.agentlink.4thtech.io/v1/health` answers 200 with `"ok":true` and every chain `"available":true`.
- The run summary of the green run shows the deploy record draft: version deployed, rollback target, health check `success`, logging read-back `success`.
- Part E done: no account or zone Logpush job, export destination or Tail Worker covers the relay Workers; the deploy record says "account logging checked" with the date.
- A run where a required secret is missing shows the notice `Worker secrets not set on agentlink-submitter…: <names>` and stays green without deploying.

## If it fails
- **`The live Worker settings are not all off`**: the lines after it name each failed condition (for example `failed invocation-logs-off: result.observability.logs.invocation_logs: boolean true`), with only field paths, JSON types and boolean, number or null values. `missing` means Cloudflare did not return the field; a setting reported on is a real logging finding: fix `apps/submitter/wrangler.toml` for that environment (or the dashboard setting) and redeploy. The check is `.github/scripts/worker-logging-settings.jq`, shared by the submitter and drop workflows. `observability` null (or absent) means not configured (off) and passes; an `observability` object must say `enabled: false`.
- **Skipped with "Worker secrets not set"**: the notice names the missing secrets; repeat the matching Part B step, then step 17.
- **`has a Worker secret SUBMITTER_CHAINS`** (or `SUBMITTER_FAUCET_CHAINS`): `pnpm exec wrangler secret delete <name> --env <staging|production> --config wrangler.toml`, then step 17.
- **Health shows a chain `"available":false`**: its gas key is missing or malformed (must be `0x` + 64 lowercase hex), or the RPC URLs are unreachable. Create and store a new key (step 6 or 9; then fund the new address) and rerun.
- **Faucet answers `faucet_empty` or `unavailable`**: fund the faucet wallet (step 15); check that its key differs from the gas key, and that its address is that environment's `SUBMITTER_FAUCET_ADDRESS_84532` in `wrangler.toml` (steps 7 and 10).
- **Faucet answers `unavailable` to every new agent, and the faucet address on the Base Sepolia explorer shows a pending transaction**: an earlier `approve` is stuck in the mempool (its fee was too low, for example under `SUBMITTER_MAX_FEE_PER_GAS_WEI`). The faucet then waits for it up to its receipt timeout (30 s by default), then refuses claims that need a new approve and sends nothing, so nothing queues behind it (M1-10b-c, M1-10b-d). It clears by itself once the stuck transaction is mined or dropped. If it stays stuck for more than an hour, raise or remove `SUBMITTER_MAX_FEE_PER_GAS_WEI` through a PR; claims resume once the faucet's pending and latest nonces match again.
- **The `Submitter pool` workflow failed** (M1-10b-e): its log names each chain and state, for example `alert chain 84532: faucet low` or `alert chain 84532: gas low`. Fund that wallet (step 15): `faucet` means the faucet wallet's USDC (or its own ETH for gas), `gas` the gas wallet. Then re-run the workflow by dispatch (Actions → Submitter pool → Run workflow). Each state word in a line means:
  - `faucet low` or `gas low`: under the threshold of step 16; fund it.
  - `faucet paused`: the faucet cannot cover one grant and is refusing claims with `paused` until it is funded.
  - `faucet off`: the health answer has `faucet: null` for that chain. The submitter answers that for a chain missing from `SUBMITTER_FAUCET_CHAINS` and for every chain when the faucet settings (the `SUBMITTER_FAUCET_*` vars in `wrangler.toml`) are missing or invalid. A chain it does serve whose faucet wallet key is missing or unreadable shows `paused`, not `off` (steps 7, 10, 14). The production submitter serves testnets only, where the faucet is expected: check the vars in `wrangler.toml`; a mainnet chain served without a faucet needs an explicit exception in `.github/scripts/submitter-pool.jq`.
  - `not available`, or `gas unknown` / `faucet unknown`: see the `"available":false` entry above. `unknown` means the field was absent or not one of the known words (an older submitter).
  - `alert: malformed answer`, `no chains served`, `malformed chain`, or `unreadable answer`: the health answer had an unexpected shape or no chains. `The submitter health read failed: HTTP <code> after 3 attempts`: the Worker did not answer 200 (check the last deploy run, [RB-10](deploy-and-verify.md)).
- **`/v1/deposit-authorization` answers 501 `not_available`**: `SUBMITTER_DEPOSIT_AUTH_CHAINS` is unset or invalid in that environment (steps 31 and 35). **503 `unavailable`**: the relay's gas key is missing, malformed or equal to the gas or faucet key (steps 30 and 34), the relay wallet has no Base Sepolia ETH, the RPC failed, or more than 3 of the relay wallet's own transactions are pending (a stuck transaction: the `deposit_relay_stuck` counter rises; check the relay address on a Base Sepolia explorer and top up its ETH or wait for the transaction to drop). **429 `rate_limited` for everyone**: the global hourly cap (`SUBMITTER_DEPOSIT_AUTH_REQUESTS_PER_HOUR`) or the hourly bound on requests that reach the relay (`SUBMITTER_DEPOSIT_AUTH_CHECKS_PER_HOUR`) is reached.
- **Faucet answers `paused`**: the faucet wallet holds less than one grant (M1-10b-e). Fund it (step 15); claims resume on the next request.
- **Production failed after deploying**: CI rolled back and set `DEPLOY_FREEZE`. Read the run summary; only the owner clears the freeze ([RB-11](rollback-and-freeze.md)).
- **Rolled back to a version before M1-10b-b**: the older faucet does not read the newer per-agent claim records. An agent who claimed earlier that UTC day can claim once more. The per-IP daily limit (20 claims by default) and the global daily cap still hold, because their records did not change format. The extra credits are therefore bounded by that day's global cap (by default 200 claims at $0.50 testnet USDC, at most $100 of testnet funds), and the risk ends with the one-day agent window.
- **Before rolling the faucet back to a version before M1-10b-b, account for the clean-up** (M1-10b-c). The older version's daily clean-up (the faucet's alarm, just after 00:00 UTC) deletes **every** per-agent claim record in the newer format, whatever its age, because it keeps only plain numbers. Rolling forward again does not bring them back. So:
  - every agent who claimed inside its window before the rollback can claim again, once, after that clean-up has run (on the old version or after rolling forward);
  - a claim whose broadcast answer was lost loses its saved transaction: a retry becomes a new claim, and the agent may be credited twice;
  - the per-IP daily limit and the global daily cap are not affected, so the extra credits stay bounded by the global cap for each UTC day the old version runs, plus one agent window after rolling forward (by default 200 claims a day at $0.50 testnet USDC).
  Testnet funds only; if that bound is too much, fund the faucet wallet with no more than one day's cap during the rollback (step 15).
- A key leaked or is suspected: put a new one (Part B) and move the remaining funds from the old address; follow `audit-rules.md` §10.3.

## Related
- `project/process/release-and-deployment.md` §1 (D-88), §1.1 (hostnames), §4.5 (Workers pipeline), §5 (deploy record), §6 (secrets inventory), §8 (rollback).
- `specs/07-sdk-transport-storage.md` §7 (submitter), `05-contracts-occ-v2.md` §9 (faucet), `audit-rules.md` SUB-7.
- [RB-10](deploy-and-verify.md) deploying and verifying, [RB-11](rollback-and-freeze.md) rollback and `DEPLOY_FREEZE`.
