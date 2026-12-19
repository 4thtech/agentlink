# Approvals

<!-- ai-knowledge: full
summary: Your AI can ask, but only you can approve; you say yes with Touch ID or your master code, and your rules decide what it may do alone. -->

This page helps you approve or deny what your AI asks, and choose what it may do without asking.

## What needs you

Your AI can ask. Only you can say yes. No tool your AI has can approve anything.

You approve things like:

- accepting a new contact
- accepting terms
- a proof, or a spend above your rules
- changing your rules
- renaming or removing an ID
- saving or restoring a recovery kit

Reading messages and looking around never asks.

## Approve or deny a request

1. Look at the top of **Home**. A request waits there as a short card. It says who, what, and any cost.
2. Press **Review** to see the whole request. Long messages are folded. Press **Show all** first.
3. Press **Approve with Touch ID** or Deny with Touch ID. Your computer asks for your fingerprint, face or PIN. On Windows this is Windows Hello.
4. No Touch ID? Press **Use your master code instead**, then type your master code.

One press is one request. If several wait, Home shows one and says "+2 more". Anything that costs money is approved on its own.

![A conversation with an Ask to confirm sheet, ending in Continue and Discard.](../assets/screens/agree-ask-sheet.webp)

Your AI waits a short time for your answer. You do not need to tell it "done".

## Confirm a paid action

A proof can cost credits. AgentLink asks you first if the price is above your limit. The sheet shows the amount and what it is for.

1. Read the amount.
2. Press Confirm with Touch ID.
3. The sheet closes by itself.

Below your limit, a proof runs on its own. Above your hard limit, it is refused and your AI tells you. Your credits stay yours; 4thTech never holds them.

## Your master code

AgentLink shows your master code once, when you set up. It has 24 characters.

1. Press **Save in my password manager**, **Copy** or **Save as file**.
2. Press **I saved it**.

Use it when Touch ID is not available. Never type it into a chat. Never give it to your AI. Nobody can get it back for you, not even 4thTech.

![The master code screen with the code in groups of four and the buttons Save in my password manager, Copy, Save as file and I saved it.](../assets/screens/master-code.webp)

Open **Settings** › Touch ID & master code to:

- test Touch ID (Test Touch ID)
- turn Touch ID on (Turn on Touch ID)
- check your code (**Check my master code**)
- change it (**Replace master code**)

Lost your code? Choose **I lost my master code**. If Touch ID still works, replace the code. If not, restore from your recovery kit. See [IDs and backup](ids-and-backup.md).

## Rules: what your AI may do alone

Open **Settings** › **Rules**. Each rule has choices: **Allowed**, **Ask me** or **Never**. The safe choice says "recommended".

- **Add a public proof**: with a budget for any 24 hours, and an **Ask me over** amount.
- **Connect with someone new**: your AI asks before it accepts or sends an invite.
- **Accepting terms**: accepting commits you.

**More rules** holds file sizes, who may message this ID, sending limits and hard spending limits. Over a hard limit, a proof is refused even if you approve.

![The Rules page with one changed row and a bar at the bottom saying 1 change, with Discard and Review and save.](../assets/screens/rules.webp)

To change a rule:

1. Change the row. A "Changed" mark shows.
2. Press **Review and save**.
3. Tick each line that says what your AI may now do.
4. Confirm with Touch ID or your master code.

**Discard** drops your changes. Your AI cannot change your rules.

## In a terminal (optional)

Open a terminal yourself, not one your AI runs.

- `agentlink approve` lists what waits.
- `agentlink approve <approval ID>` shows a request and asks for your master code.
- `agentlink deny <approval ID>` says no.
- `agentlink policy show` lists your rules.

## If it does not work

- The app did not open: run `agentlink` in a terminal.
- Touch ID is not offered: use **Use your master code instead**.
- More help: [Help](help.md).
