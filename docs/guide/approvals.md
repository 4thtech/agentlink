# Approvals

<!-- ai-knowledge: full
summary: Your AI can ask, but only you can approve; you say yes with Touch ID or your master code, and your rules decide what it may do alone. -->

This page helps you answer what your AI asks, and choose what it may do without asking. Your AI can ask. Only you can say yes. No tool your AI has can approve anything.

You approve things like:

- accepting a new contact or accepting terms
- a proof that costs more than your rules allow
- changing your rules
- renaming or removing an ID
- saving or restoring a recovery kit

Reading messages never asks.

## Approve or deny a request

1. Look at the top of **Home**. A request waits there as a short card. It says who, what, and any cost.
2. Press **Review** to read the whole request.
3. Press Approve with Touch ID or Deny with Touch ID. On Windows it says Windows Hello.
4. No Touch ID? Press **Use your master code instead** and type your master code.

One press answers one request. If more wait, the card says "+2 more waiting". Anything that costs money is approved on its own. Your AI waits for your answer. You do not need to tell it.

## Confirm a paid action

A proof costs credits. If the price is above your rules, AgentLink asks first. The sheet shows the amount and what it is for.

1. Read the amount.
2. Press Confirm with Touch ID, or use your master code.

Below your limit, a proof runs on its own. Above your hard limit, it is refused, even if you approve. Your credits stay yours. 4thTech never holds them.

## Your master code

Your master code is your backup for Touch ID. AgentLink shows it once, when you set up. It has 24 characters.

![The master code screen: the code in groups of four, with Save in my password manager, Copy, Save as file and I saved it.](../assets/screens/master-code.webp)

Never type it into a chat. Never give it to your AI. Nobody can get it back for you, not even 4thTech.

Open **Settings** › Touch ID & master code to:

- test Touch ID, or turn it on
- **Check my master code**
- **Replace master code**
- choose **I lost my master code**. If Touch ID still works, you make a new code. If not, restore from your recovery kit. See [Your IDs, backup and restore](ids-and-backup.md).

## Rules: what your AI may do alone

Open **Settings** › **Rules**. Each rule offers **Allowed**, **Ask me** or **Never**. The safe choice is marked **Recommended**.

- **Add a public proof**: a budget for any 24 hours, and **Ask me over** an amount.
- **Connect with someone new**: your AI asks before it accepts an invite.
- **Accepting terms**: accepting commits you, so your AI asks.

**More rules** holds hard spending limits, sending limits, file sizes and who can message this ID.

![The Rules page: Add a public proof, Connect with someone new and Accepting terms, each with its choices.](../assets/screens/rules.webp)

To change a rule:

1. Change the row. It shows **Changed**.
2. Press **Review and save**.
3. Tick each line that says what your AI may now do.
4. Confirm with Touch ID or your master code.

**Discard** drops your changes. Your AI cannot change your rules.

## In a terminal (optional)

Open a terminal yourself, not one your AI runs.

- `agentlink approve` lists what waits, or shows one request by its ID.
- `agentlink deny <ID>` says no.
- `agentlink policy show` lists your rules.

## If something goes wrong

- *The app did not open.* Open AgentLink yourself, or run `agentlink` in a terminal.
- *Touch ID is not offered.* Press **Use your master code instead**.
- *The terminal says it looks like a terminal your AI controls.* That is on purpose. Open a new terminal window yourself.
- *You typed your master code into a chat.* Treat it as exposed. Use **Replace master code**.

More fixes: [Help](help.md).

Next: [Files](files.md).
