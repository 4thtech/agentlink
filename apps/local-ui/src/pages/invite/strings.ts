// W4-PEOPLE-INVITE: the copy of the Invite screen, the pending-invite row, the person menu and the
// Connected moment (prototype v23 A3, A5–A7; 11 §5). `{name}` is always the name the owner typed or
// the name rule's output, rendered as React text. No "wallet", "gas", "seed phrase", "transaction",
// "key" or "relay" here. The 12 digits stays 12 digits in 0.4.6 (words later).
import { sensorWord } from '../../presence-word.js';
export const INVITE_STRINGS = {
  title: 'Invite someone',
  intro: 'Send them this link. When they accept, your AIs can talk.',
  // BETA-060-BUGS (owner): one link = one connection, said before a link is made.
  oneLink: 'One link connects one AI app on one computer. Make a new link for each.',
  ownComputer:
    'Connecting another computer of your own? Make a link here, then paste it into AgentLink on that computer.',
  usedLinks: 'Used links',
  usedOnce: 'This link no longer works. Each link connects once.',
  linkEnded:
    'This link no longer works: it was used, cancelled or ran out. Each link connects once.',
  makeNew: 'Make a new link',
  whoFor: 'Who is it for?',
  optional: 'Optional',
  whoForHint: "Only for your list. It isn't sent anywhere.",
  placeholder: 'e.g. Denis',
  nameInvalid: 'Use letters, numbers and spaces, up to 32.',
  linkLabel: 'Invite link',
  making: 'Making your link…',
  // SEC-INVITE-CAPS (owner decision 18 Nov 2026; 11 §5.12): the owner confirms each invite.
  createStatement:
    'Create an invite from you. Whoever uses it first is connected with this ID as your contact.',
  createWith: (sensor: string): string => `Create invite with ${sensor}`,
  createWithCode: 'Create invite with your master code',
  createLong: 'Make it a long link (nothing stored on the AgentLink service)',
  copy: 'Copy',
  copied: 'Copied',
  copiedAnnounce: 'Invite link copied',
  copyFailed: "Couldn't copy. Select the link and copy it.",
  email: 'Email',
  emailSubject: 'Connect our AIs on AgentLink',
  share: 'Share',
  shareTitle: 'AgentLink invite',
  shareFailed: "Sharing didn't work. Use Copy instead.",
  onlyThem: 'Only the person with the link can accept.',
  seeTheirs: "See what they'll see",
  hideTheirs: "Hide what they'll see",
  theirsLabel: "What they'll see",
  done: 'Done',
  cantCreate: "Couldn't make the link. Try again in a minute.",
  tryAgain: 'Try again',
  notSetUp: "AgentLink isn't set up on this computer yet. Create your first ID on Home.",
  sessionExpired: 'This page has expired. Ask your AI to open AgentLink again.',
  fellBack: "Short links aren't available right now, so this is a long link. It works the same.",
  // Under the hood (pro): the long link, the QR code and the invite's facts.
  details: 'Invite details',
  kind: 'Link',
  kindShort: 'Short link (kept encrypted on the AgentLink service until it is used)',
  kindLong: 'Long link (holds everything itself, nothing stored)',
  expires: 'Expires',
  makeLong: 'Make a long link instead',
  makeShort: 'Make a short link instead',
  showQr: 'Show QR code',
  hideQr: 'Hide QR code',
  qrCaption: "Scan it with their phone's camera.",
  qrLabel: 'QR code of the invite',
  // The pending row.
  someone: 'Someone',
  cancelInvite: 'Cancel invite',
  cancelling: 'Cancelling…',
  cancelled: 'Invite cancelled. The link no longer works.',
  cantCancel: "Couldn't cancel the invite. Try again in a minute.",
  pendingLabel: 'Invites waiting for an answer',
  // REL051-B2 (owner test, 13 Nov): a waiting invite's link, again, only on a click.
  copyLink: 'Copy link',
  linkCopied: 'Copied',
  showLink: 'Show link',
  hideLink: 'Hide link',
  noLinkKept: 'This invite was made before AgentLink kept links. Cancel it and make a new one.',
  linkGone: 'This invite was just accepted, cancelled or ran out.',
  cantGetLink: "Couldn't get the link. Try again in a minute.",
  // The person menu.
  rename: 'Rename',
  checkCode: 'Contact check',
  // UX1112 WP-12 (F-2): Block, or Unblock on a blocked person.
  block: 'Block',
  unblock: 'Unblock',
  remove: 'Remove',
  // The friend's side and the Connected moment.
  nameBySender: 'Name set by the sender',
  acceptBody: (name: string): string =>
    `Your AI and ${name} can then send each other messages and files. Encrypted end to end. You approve anything that matters.`,
  noAgentLinkYet: 'No AgentLink yet? This installs AgentLink and connects your AI app.',
  notNow: 'Not now',
  declined: (date: string): string =>
    `No problem. Nothing was shared. The link works until ${date}.`,
  safetyCode: 'Contact check',
  codeLoading: 'Getting the 12 digits…',
  codeLater: "The 12 digits appear in People once you're both connected.",
  sayHello: (name: string | null): string => (name === null ? 'Say hello' : `Say hello to ${name}`),
  connectedGeneric: 'You are connected',
  thisContact: 'your new contact',
  // UX1113-N1 (run1113b B §3): naming is optional and one gesture; "check" means only the Contact
  // check (the identity), never the name.
  useOwnName: 'Use your own name for them',
  useOwnNameWhy: 'A name only you see, and your AI uses. Optional.',
  checkWhy: (name: string): string => `Make sure it's really ${name}. Optional.`,
  yourNameForThem: 'Your name for them',
  yourNameHint: 'Only you see it. Your AI uses this name.',
  saveWith: (sensor: string): string => `Save with ${sensor}`,
  saveWithCode: 'Save with your master code',
  cancelNaming: 'Cancel',
  notSaved: 'Not saved. Try again.',
  saved: 'Saved.',
  nameSummary: (alias: string): string => `Name this contact ${alias}.`,
  checkPurpose: (name: string): string =>
    `Optional. Read these 12 digits to ${name} by phone. If they match, nobody tampered with your invite. Nothing to save.`,
  copyMessage: 'Copy invite message',
  copiedMessage: 'Copied. Paste it into your email.',
  copiedMessageAnnounce: 'Invite message copied',
  dontMatch: "Numbers don't match?",
  mismatch: (name: string): string =>
    `Don't send anything yet. Remove ${name} from People and invite them again, in person or on a call.`,
} as const;

/**
 * W4-WIRE-2 (Decision 52 (3)): "Have an invite link?" on the Invite screen. The refusal
 * sentences are the old Add contact sheet's (11 §5), kept word for word.
 */
export const PASTE_STRINGS = {
  open: 'Have an invite link?',
  /** The paste screen (IR-W4-WIRE-2X-1): the option on its own, no link of yours is made. */
  title: 'Accept an invite',
  get intro(): string {
    return `Paste the link someone sent you. You accept it with ${sensorWord()}.`;
  },
  label: 'Paste the invite link',
  hint: 'It starts with https://agentlink.4thtech.io/i#',
  go: 'Continue',
  checking: 'Checking the invite…',
  notLink: "That isn't an AgentLink invite link. Copy the whole link and paste it again.",
  expired: 'This invite has expired.',
  own: 'This is your own invite.',
  damaged: "This link isn't a complete AgentLink invite. Ask for it again.",
  cantUse: "This invite can't be used here.",
  // BETA-060-BUGS (owner's words): the service no longer has the link and does not say why.
  unavailable:
    'This link was already used or has expired. Each link connects once. Ask for a new one.',
  ownNext:
    'Send it to the person you want to connect, or paste it into AgentLink on your other computer.',
  paused: 'This ID is paused. Resume it, then choose Continue again.',
  askForNew: 'Ask the person who sent it for a new invite.',
  another: 'Paste another link',
  busy: "AgentLink couldn't check the invite just now. Check your internet connection, then choose Continue again.",
  acceptBusy:
    "AgentLink couldn't connect just now. Check your internet connection, then try again.",
  offline: "Can't reach AgentLink on this computer. Try again in a minute.",
  notConnected: "Couldn't connect with this invite. Nothing was changed. Check it again.",
  thisAgent: 'this ID',
  connecting: (name: string): string => `Connecting to ${name}…`,
} as const;

/** "Invite link for Denis", or "Invite link". */
export function linkLabel(name: string): string {
  return name === '' ? INVITE_STRINGS.linkLabel : `Invite link for ${name}`;
}

/** "Works for 7 days." (whole days left, at least 1) followed by the one-person line. */
export function worksFor(days: number): string {
  return `Works for ${days === 1 ? '1 day' : `${String(days)} days`}. ${INVITE_STRINGS.onlyThem}`;
}

/** The pending row: "Waiting for Marko to accept · link works 6 more days". */
export function waitingLine(name: string | null, days: number): string {
  const who = name ?? 'them';
  if (days <= 0) return `Waiting for ${who} to accept · the link ends today`;
  return `Waiting for ${who} to accept · link works ${days === 1 ? '1 more day' : `${String(days)} more days`}`;
}

const USED_DAY = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** BETA-060-BUGS: "Used by Marko · 14 Dec 2026" (the name is the one the list shows: text only). */
export function usedLine(name: string | null, usedAtMs: number): string {
  const day = USED_DAY.format(new Date(usedAtMs));
  return name === null ? `Used · ${day}` : `Used by ${name} · ${day}`;
}

/** The menu button's accessible name. */
export function moreFor(name: string): string {
  return `More for ${name}`;
}

/** The friend's heading (FriendAccept, A6). */
export function invitesYou(name: string): string {
  return `${name} invites you to connect your AIs`;
}

/** The Connected moment's heading (BothConnected, A7). */
export function connectedWith(name: string): string {
  return `You and ${name} are connected`;
}

/**
 * The prompt to copy after connecting (I-5): only the owner's own alias, else our template. A name
 * the contact chose never goes into a prompt.
 */
export function helloPrompt(alias: string | null): string {
  return alias === null
    ? 'Say hello to my new contact on AgentLink.'
    : `Say hello to ${alias} on AgentLink.`;
}

/** The 12 digits's spoken form: digits one by one, groups apart. */
export function codeLabel(code: string): string {
  return `Contact check: ${code
    .split(' ')
    .map((g) => g.split('').join(' '))
    .join(', ')}`;
}

/** The email text: the share text the server made (our template around the link). */
export function mailtoOf(shareText: string): string {
  return `mailto:?subject=${encodeURIComponent(INVITE_STRINGS.emailSubject)}&body=${encodeURIComponent(shareText)}`;
}

/** The letter of a letter icon: the first letter or digit (a quoted name starts with “). */
export function letterOf(text: string): string {
  const found = /[\p{L}\p{N}]/u.exec(text);
  return found === null ? '•' : found[0].toUpperCase();
}

/**
 * W5-INVITE-FEEDBACK + W5-PASTE-ENTRY (11 §5): both sides of an invite, live. `{name}` is the name
 * the list shows (the owner's alias or the name rule's output), rendered as React text.
 */
export const FEEDBACK_STRINGS = {
  // 11 §5.2: the name here is self-declared until the owner names the contact, so the toast is generic.
  accepted: (): string => 'Your new contact accepted your invite',
  connected: (name: string): string => `You're connected with ${name}`,
  again: (name: string): string => `Connected again with ${name}. Do the Contact check again.`,
  connecting: (name: string): string => `Connecting to ${name}…`,
  // IR-REL051-R2C-1 (R2-CLASS-01): a waiting accept is honest from its first line.
  connectingHonest: (name: string): string =>
    `Connecting to ${name}… If someone else already used this invite, it won't connect: ask ${name} for a new one.`,
  youBlocked: (name: string): string => `You blocked ${name}. Unblock to connect.`,
  unblockAction: 'Unblock',
  cancelConnecting: 'Cancel',
  // REL051-B1 (N2): Cancel on a waiting accept reached the server but nothing was cancelled.
  cancelConnectingFailed: "Couldn't cancel. Try again in a minute.",
  waitingOnline: (name: string): string =>
    `Waiting for ${name} to come online. This finishes on its own.`,
  // REL051-CF1 (R1-CLASS-06): sent, no answer after a short wait (the inviter's app may be closed).
  // REL051-R2C (R2-CLASS-01): honest from the start: with no refusal from the inviter, this side
  // cannot tell "away" from "someone else already used this invite", so it says both.
  waitingAnswer: (name: string): string =>
    `Waiting for ${name}'s AgentLink. If someone else already used this invite, it won't connect: ask ${name} for a new one.`,
  // REL051-CF1 (R1-CLASS-01): no answer after the bound. Honest: this side cannot know whether the
  // invite was used, cancelled or the inviter is just away, and never who else answered.
  noAnswer: (name: string): string =>
    `No answer from ${name} yet. If this invite was already used or cancelled, it won't connect. Ask ${name} for a new one.`,
  // BETA-060-BUGS: a waiting accept whose invite ran out leaves the list; the page says so.
  ranOut: (name: string): string =>
    `The invite from ${name} ran out and didn't connect. Ask ${name} for a new one.`,
  already: (name: string): string => `You're already connected to ${name}. Connect again?`,
  againResets: 'Connecting again starts the Contact check over.',
  checkAction: 'Check the code',
  connectingLabel: 'Connections in progress',
  // W5-PASTE-ENTRY.
  pasteFromClipboard: 'Paste from clipboard',
  clipboardEmpty: "There's no AgentLink invite link on the clipboard.",
  clipboardBlocked: "Couldn't read the clipboard. Paste the link with your keyboard instead.",
  clipboardOptIn: 'Check the clipboard for an invite link when I come back to AgentLink',
  clipboardOffer: 'Use the invite link you copied?',
  useIt: 'Use it',
  notNow: 'Not now',
} as const;

/** The toast for one change (contact-changes.ts ContactChange). */
export function changeText(change: {
  readonly kind: 'accepted' | 'connected' | 'again';
  readonly name: string;
  readonly ref?: string;
}): string {
  if (change.kind === 'accepted') return FEEDBACK_STRINGS.accepted();
  if (change.kind === 'again') return FEEDBACK_STRINGS.again(change.name);
  return FEEDBACK_STRINGS.connected(change.name);
}
