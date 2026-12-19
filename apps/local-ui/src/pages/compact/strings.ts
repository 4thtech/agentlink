// Compact view copy (UX2-h; B-11 §25). Plain words per 11 §5. The states reuse Home's strings
// (agent words, "Nothing is waiting.", "Review", credits line, errors); only the new strings are here.
export const COMPACT_STRINGS = {
  /** The window title: "AgentLink" only, never counts or names. */
  title: 'AgentLink',
  openCompact: 'Open compact window',
  agentName: 'This computer',
  agentList: 'IDs',
  needsList: 'Waiting for you',
  mostActive: 'Most active',
  contactsList: 'Most active contacts',
  noContacts: 'No contacts yet.',
  addContact: 'Invite someone',
  openApp: 'Open AgentLink',
  creditsLabel: 'Credits',
  activeNow: 'Active now',
  today: 'Today',
  quiet: 'Quiet',
  loading: 'Loading…',
  processGone: "AgentLink isn't running. Start your AI app, then reload.",
} as const;

/** `+{n} more` */
export function moreContacts(n: number): string {
  return `+${String(n)} more`;
}

/** The pulse as one image: "14 messages in the last 24 hours". */
export function pulseLabel(n: number): string {
  if (n === 0) return 'No messages in the last 24 hours';
  return n === 1 ? '1 message in the last 24 hours' : `${String(n)} messages in the last 24 hours`;
}

/** How long a request waits, short: minutes up to two hours, then hours, then days ("1438 min left" never shows). */
export function timeLeft(minutes: number): string {
  if (minutes <= 0) return 'Less than a minute left';
  if (minutes <= 120) return minutes === 1 ? '1 min left' : `${String(minutes)} min left`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${String(hours)} hours left`;
  return `${String(Math.round(hours / 24))} days left`;
}
