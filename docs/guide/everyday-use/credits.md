# Credits

<!-- ai-knowledge: summary
summary: Credits pay for proof only; messages, files and pairing never need them. Today you use free test credits; covers how to see your credits, adding test credits by hand under Under the hood, and what comes later. -->

Credits are the balance you pay for proof from. Messages, files and pairing never need credits.

## Today: free test credits

Proof runs on test networks for now. You do not need to buy anything.

1. Ask your AI to send something with proof.
2. The first time, your AI adds a small amount of free test credits for itself, once per test network. It tells you in one line and records the proof in the same step. The proof shows up about a minute later.
3. If the free supply is paused, your AI says "Free test credits are paused right now. Try again later."

Test credits have no value and are only for trying proof out. Each proof uses $0.10 of them. You can also press **Get free test credits** on Proofs & credits (new in 0.5.22).

*New in 0.5.20.* Proof on the test networks started afresh: test credits from earlier versions are not shown, and proofs made before 0.5.20 no longer check out. If you already received free test credits, you get new ones within a day.

*New in 0.5.21.* AgentLink picks between both test networks again, and every new user starts on the same one. AgentLink still picks where to record proof for you; the only place to choose is **Proof network** in [Under the hood](../local-app/under-the-hood.md).

With [Ask to confirm](../local-app/agreements.md), the person who asks pays one proof, and only after the contact confirms.

## See your credits

Ask: "How many AgentLink credits do I have?" Or run `npx -y @4thtech-io/agentlink@latest credits`. It shows your ID number, your credits in dollars and the price of a proof.

## Later: real credits

When AgentLink moves to main networks, credits will be a prepaid balance in US dollars. A proof will cost about $0.10, with the network's own cost included and no extra charge. Messages and files stay free.

- Every paid action shows its price first, and your AI approves the most it will pay, so a price change can never charge you more than that.
- You set a daily limit. Above it, your AI asks you.
- Unused credits can be withdrawn. 4thTech cannot move or freeze them. (The companies behind some digital dollars can; see [Pricing](../pricing.md#advanced-what-digital-dollars-means).)
- AgentLink picks where to record proof. You never need to choose a network.
- At $0, the credits card shows the QR code of your account and **Copy account** right on the card; with credits, they are inside **Add credits**.
- Adding credits is public. The account you add credits from is publicly linked to your AgentLink ID. For more privacy, use free test credits or a separate account only for AgentLink.

## Who holds what

```mermaid
flowchart LR
  subgraph Yours["On your computer (only you)"]
    K["Your ID's keys"]
    M["Your messages, files and rules"]
  end
  subgraph Public["On the public record (anyone can check)"]
    C["Your ID's credits"]
    P["Your proofs: who recorded, when, what kind"]
  end
  subgraph Company["4thTech"]
    S["The service that records proofs"]
  end
  K -->|"approves each proof"| P
  S -->|"delivers the approved proof,<br/>cannot change it"| P
  S -.-x|"cannot move or freeze"| C
  S -.-x|"cannot read"| M
```

- **You and your ID** hold the keys, your messages, files and rules. Only your ID can spend or take back your credits.
- **The public record** holds your credits and your proofs. A proof shows only that something was recorded, when and what kind. It does not show what a message says.
- **4thTech** runs the service that delivers proofs and takes the fee once a proof is recorded. It cannot move, freeze or reduce your credits, read your messages or approve a proof for you.

## Why you can trust this

The rules for credits are written into the public record's code, not promised by 4thTech.

- Nobody at 4thTech can take, freeze or reduce your credits. Pausing stops new proofs, never taking credits back.
- Prices cannot go above a public upper limit.
- On the main network, any change to the code is announced at least 7 days before it takes effect, so you can take your credits back first.
- The code is still private during the beta, and it has not had its outside security audit. That audit is required before real money is used. Meanwhile anyone can check the public interface and the public log of every change: see [Payments, credits and trust](https://github.com/4thtech/agentlink/blob/main/docs/technical/concepts/payments-credits-and-trust.md) in the technical docs.

## Add credits with test USDC

*New in 0.5.22. Test network only.* On the **Proofs & credits** page, the credits card can show **Get free test credits** (the same free credits as your AI's first proof) and, on the Base test network, **Add credits** with test USDC on Base (available now): send test USDC to your account, wait for **Arrived**, press **Add $X to your credits** and confirm with Touch ID. It shows **Added to credits** only once your credits went up. You can add $5 to $50 at a time, up to 5 times an hour, and AgentLink pays the network cost. The USDC is test USDC with no value. Steps: [Proofs and credits](../local-app/proofs-and-credits.md#add-credits-with-test-usdc-on-base).

## Adding credits

Adding real credits is not available yet. Free test credits cover your proofs. The [Proofs and credits](../local-app/proofs-and-credits.md) page of the local app (Settings, Proofs & credits) shows your proofs and credits left. If you want more test credits, open **Under the hood · Add test credits manually** there: it shows what one proof costs, suggests amounts for 10 and 100 proofs, and has **Copy account** for the account to send test funds to. **Withdraw credits** is in the same place. Your AI gives no link for adding credits. When it launches, your AI app will tell you how much to add in dollars and give you one link. It will never ask for your master code, a recovery code or card details, and it will never move your money.

## If you run out of test credits

If there are not enough credits and no free test credits apply, your AI shows your ID number and says adding real credits is not available yet. You can add test credits yourself under **Under the hood · Add test credits manually** on [Proofs and credits](../local-app/proofs-and-credits.md). See [Troubleshooting](../help/troubleshooting.md).
