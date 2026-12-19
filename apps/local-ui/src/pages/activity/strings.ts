// Activity page copy (design-1112 spec §7; 11 §5: plain words, no "wallet", "chain", "transaction",
// "hash" or "policy"). Checked by strings.test.ts against the 11 §5.1 never-say list.
//
// Every row is one plain sentence. `{who}` is a person's name (shown as text in <bdi>), `{file}` a file
// name the owner's AI chose, `{n}` a count. A template that needs a person comes as a pair: with the
// name, and without it for a person this page cannot name (a neutral wording, never a blank or a dash).
export type Pair = readonly [withWho: string, withoutWho: string];

export const ACTIVITY_COPY = {
  title: 'Activity',
  lead: 'Everything that was decided or changed in your name, by you or by your rules.',
  tableLabel: 'Activity, newest first',
  loading: 'Loading activity…',
  // Counts (last 7 days); each one is a filter
  countsLabel: 'The last 7 days. Choose one to show only those.',
  countApproved: 'approved by you',
  lastWeek: 'Last 7 days:',
  countRules: 'allowed by your rules',
  countBlocked: 'denied or blocked',
  countProofs: 'proofs added',
  countProof: 'proof added',
  countProofsNoCredits: 'no credits used',
  countProofsCredits: '{usd} in credits',
  // Filters, search, live state
  filterLabel: 'Show',
  filterAll: 'All',
  filterApprovals: 'Approvals',
  filterProofs: 'Proofs',
  filterPeople: 'People & IDs',
  filterSafety: 'Safety',
  filterEmpty: 'Nothing of this kind yet.',
  searchLabel: 'Search activity',
  searchPlaceholder: 'Search',
  searchEmpty: 'Nothing matches that search.',
  asOf: 'As of',
  today: 'Today',
  yesterday: 'Yesterday',
  // Approvals: "You approved sending {file} to {who}"
  approved: 'You approved {action}',
  approvedByRules: 'Your rules allowed {action}',
  denied: 'You denied {action}',
  cancelled: 'You cancelled {action}',
  askedByAi: 'Asked by your AI',
  /** D-160: an approved ask to confirm, and your answer to theirs (who prepared it is not stored). */
  askCharged: 'Charged only when they confirm',
  askFree: 'Free for you',
  // QA2: accepting an invite is the owner's own act (also when done in the app), never "asked by".
  inviteAccepted: ["You accepted {who}'s invite", 'You accepted an invite'] as Pair,
  inviteDeclined: ["You declined {who}'s invite", 'You declined an invite'] as Pair,
  inviteCancelled: [
    "You cancelled accepting {who}'s invite",
    'You cancelled accepting an invite',
  ] as Pair,
  inviteByYou: 'Confirmed by you',
  decidedByRulesLine: 'decided by your rules',
  nothingSent: 'nothing was sent',
  nothingAccepted: 'nothing was accepted',
  pillApproved: 'Approved',
  pillByRules: 'By your rules',
  pillDenied: 'Denied',
  pillCancelled: 'Cancelled',
  // The action each approval was about (a gerund; the owner's AI asked for it)
  actSendMessage: ['sending a message to {who}', 'sending a message'] as Pair,
  actSendFile: ['sending {file} to {who}', 'sending {file}'] as Pair,
  actSendFiles: ['sending {n} files to {who}', 'sending {n} files'] as Pair,
  actSendFileUnnamed: ['sending a file to {who}', 'sending a file'] as Pair,
  actAddProof: ['adding proof to a message to {who}', 'adding proof to a message'] as Pair,
  actAcceptInvite: ['accepting an invite from {who}', 'accepting an invite'] as Pair,
  actOfferTerms: ['offering terms to {who}', 'offering terms'] as Pair,
  // D-160: an ask to confirm, and your answer to theirs (never the words of the ask, I-5).
  actAsk: ['asking {who} to confirm', 'asking a contact to confirm'] as Pair,
  actConfirmAsk: ['confirming what {who} asked', 'confirming what a contact asked'] as Pair,
  actAcceptTerms: ['accepting terms from {who}', 'accepting terms'] as Pair,
  actRejectTerms: ['rejecting terms from {who}', 'rejecting terms'] as Pair,
  actCounterTerms: [
    'answering the terms from {who} with your own',
    'answering terms with your own',
  ] as Pair,
  actAcceptRecord: ['accepting the agreed record with {who}', 'accepting an agreed record'] as Pair,
  actRejectRecord: ['rejecting the agreed record with {who}', 'rejecting an agreed record'] as Pair,
  actShareProofKey: ['letting {who} check a proof', 'letting someone check a proof'] as Pair,
  actUnknown: ['a request from {who}', 'a request'] as Pair,
  // Opened row: what it was, in a sentence of its own
  whatSendMessage: 'Send a message',
  whatSendFile: 'Send a file',
  whatSendFiles: 'Send {n} files',
  whatAddProof: 'Add proof to a message',
  whatAcceptInvite: 'Accept an invite',
  whatOfferTerms: 'Offer terms',
  whatAsk: 'Ask to confirm',
  whatConfirmAsk: 'Confirm an ask',
  whatAcceptTerms: 'Accept terms',
  whatRejectTerms: 'Reject terms',
  whatCounterTerms: 'Answer terms with your own',
  whatAcceptRecord: 'Accept an agreed record',
  whatRejectRecord: 'Reject an agreed record',
  whatShareProofKey: 'Let a contact check a proof',
  whatUnknown: 'A request from your AI',
  // Opened row labels
  rowWhat: 'What',
  rowFiles: 'Files',
  rowDecidedBy: 'Decided by',
  rowCost: 'Cost',
  rowWhen: 'When',
  rowResult: 'Result',
  decidedByYou: 'You',
  decidedByRules: 'Your rules',
  // Proofs
  proofRecorded: [
    'Proof recorded for your message to {who}',
    'Proof recorded for your message',
  ] as Pair,
  proofSubmitted: [
    'Proof is being added to your message to {who}',
    'Proof is being added to your message',
  ] as Pair,
  proofNeedsCredits: [
    'Proof for your message to {who} is waiting for credits',
    'Proof for your message is waiting for credits',
  ] as Pair,
  proofFailed: [
    'Proof for your message to {who} did not go through',
    'Proof for your message did not go through',
  ] as Pair,
  proofReceived: [
    '{who} added proof to a message for you',
    'A contact added proof to a message for you',
  ] as Pair,
  proofLine: 'Public and permanent · the message itself stays private',
  pillRecorded: 'Recorded',
  pillSubmitted: 'Sending',
  pillNeedsCredits: 'Needs credits',
  pillFailed: 'Failed',
  pillReceived: 'Received',
  // Blocks
  senderBlocked: 'A message from someone you are not connected with was dropped',
  senderLine: 'Sender {code}',
  pillDropped: 'Dropped',
  contactBlocked: ['You blocked {who}', 'You blocked a contact'] as Pair,
  contactBlockedLine: 'Their messages are dropped from now on',
  contactUnblocked: ['You unblocked {who}', 'You unblocked a contact'] as Pair,
  contactUnblockedLine: 'Their messages reach you again',
  pillUnblocked: 'Unblocked',
  // SEC-INVITE-CAPS (D-156; 11 §5.12).
  contactKept: [
    'You kept {who}, connected by your AI',
    'You kept a contact your AI connected',
  ] as Pair,
  contactKeptLine: 'Your AI can send to them now',
  pillKept: 'Kept',
  contactChecked: [
    'You did the Contact check with {who}',
    'You did the Contact check with a contact',
  ] as Pair,
  contactCheckedLine: 'The 12 digits matched on both sides',
  pillChecked: 'Checked',
  pillBlocked: 'Blocked',
  // People
  contactConnectedYours: ['{who} accepted your invite', 'Someone accepted your invite'] as Pair,
  contactConnectedTheirs: ['You accepted the invite from {who}', 'You accepted an invite'] as Pair,
  contactConnected: ['You and {who} are now connected', 'You connected with a contact'] as Pair,
  contactConnectedLine: 'Now in People',
  contactRemoved: ['You removed {who}', 'You removed a person'] as Pair,
  contactRemovedLine: 'No longer in your People list',
  contactRevoked: ['{who} removed the connection', 'A contact removed the connection'] as Pair,
  contactRevokedLine: 'You are no longer connected',
  contactRenamed: '{former} is now called {new}',
  contactRenamedLine: 'Shown under the new name in People',
  // R1-SEC-03 (04 §3.6, 11 §6): never the second party's name, only the contact the invite connected.
  inviteAnsweredTwice: [
    'Someone else also answered your invite. Compare the 12 digits with {who} before you trust this contact.',
    'Someone else also answered your invite. Do the Contact check before you trust this contact.',
  ] as Pair,
  inviteAnsweredTwiceLine: 'Their answer was refused. Nobody else was connected',
  pillAnsweredTwice: 'Answered twice',
  pillConnected: 'Connected',
  pillRemoved: 'Removed',
  pillRenamed: 'Renamed',
  // D-160 Ask to confirm (11 §5.16): who withdrew or dismissed an ask. The contact only, never the
  // statement (I-5).
  askWithdrawnByYou: ['You withdrew your ask to {who}', 'You withdrew this ask'] as Pair,
  askWithdrawnByAi: ['Your AI withdrew its ask to {who}', 'Your AI withdrew this ask'] as Pair,
  askWithdrawnLine: 'Ask to confirm · Not charged',
  askDismissedAi: [
    'You dismissed an ask your AI prepared for {who}',
    'You dismissed an ask your AI prepared',
  ] as Pair,
  askDismissedYours: ['You discarded your ask to {who}', 'You discarded an ask'] as Pair,
  askDismissedLine: 'Ask to confirm · Nothing was sent',
  askReplacedLine: 'Ask to confirm · Replaced by your newer ask · Nothing was sent',
  pillWithdrawn: 'Withdrawn',
  pillDismissed: 'Dismissed',
  linkConversation: 'Open the conversation',
  // Rules, IDs, apps, backup
  rulesChanged: 'You changed your rules',
  rulesChangedLine: 'The new rules apply from now on. Open Rules to see them',
  pillRules: 'Rules',
  idCreated: 'You created a new ID',
  idCreatedNamed: 'You created the ID {name}',
  idCreatedLine: 'It appears in My IDs',
  idRemoved: 'You removed an ID',
  idRemovedLine: 'It is gone from My IDs',
  idPaused: 'You paused an ID',
  idPausedLine: 'It sends and receives nothing until you resume it',
  idResumed: 'You resumed an ID',
  idResumedLine: 'It sends and receives again',
  idRenamed: 'You renamed an ID to {name}',
  idRenamedUnnamed: 'You renamed an ID',
  idRenamedLine: 'Your people were told',
  pillId: 'ID',
  appConnected: 'You connected {app} to AgentLink',
  appConnectedUnnamed: 'You connected an AI app to AgentLink',
  appConnectedLine: 'It can ask on your behalf, and you decide',
  appDisconnected: 'You disconnected {app} from AgentLink',
  appDisconnectedUnnamed: 'You disconnected an AI app from AgentLink',
  appDisconnectedLine: 'It can no longer ask for anything',
  pillApp: 'AI app',
  backupSaved: 'You saved a recovery kit',
  backupSavedLine: 'Keep the file and your recovery code safe',
  pillBackup: 'Backup',
  // RESTORE-TRACES (D-156; 11 §5): the restore entry of the spending history. No amount.
  restoreGuardRestore: 'This ID was restored from a backup',
  restoreGuardUpdate: 'AgentLink was updated on this computer',
  restoreGuardOpen:
    'For 24 hours, AgentLink asks you before anything that costs money (until {time}). This entry is not a charge.',
  restoreGuardClosed:
    'For 24 hours, AgentLink asked you before anything that cost money. This entry is not a charge.',
  // Links in an opened row
  linkPeople: 'See in People',
  linkProofs: 'View proofs',
  linkRules: 'Open rules',
  linkIds: 'Open My IDs',
  linkApps: 'Open AI apps',
  linkBackup: 'Open backup',
  // Paging
  showMore: 'Show earlier',
  loadingMore: 'Loading…',
  // Empty
  emptyTitle: 'Nothing here yet.',
  emptyPrompt: 'When your AI asks for something, or your rules decide for you, it shows up here.',
  // Problems
  tryAgain: 'Try again',
  errorTitle: "Activity didn't load.",
  errorBody: 'Nothing changed. Try again in a moment.',
  offlineTitle: "Can't reach AgentLink on this computer.",
  offlineBody: 'Check that your AI app is still open, then try again.',
  sessionTitle: 'This page has ended.',
  sessionBody: 'Ask your AI to open AgentLink again.',
  notSetUpTitle: "AgentLink isn't set up on this computer yet.",
  notSetUpPrompt: 'create your first ID on Home',
} as const;

/** The AI apps by the ids the feed carries (06 §7), as the owner knows them. */
export const APP_NAMES: Readonly<Record<string, string>> = {
  'claude-code': 'Claude Code',
  'claude-desktop': 'Claude Desktop',
  codex: 'Codex',
  'gemini-cli': 'Gemini CLI',
  opencode: 'OpenCode',
  antigravity: 'Antigravity',
  cursor: 'Cursor',
  windsurf: 'Windsurf',
};

/**
 * The short labels Home's recent-activity strip still shows (`pages/home`, not part of this page; its
 * owner moves it to the sentences above). Kept as they were.
 */
export const ACTIVITY_STRINGS = {
  approved: 'You approved a request',
  approvedByRules: 'Approved by your rules',
  denied: 'You denied a request',
  cancelled: 'You cancelled a request',
  proofSent: 'Proof for a message you sent',
  proofReceived: 'A contact added proof to a message for you',
  senderBlocked: 'You blocked an unknown sender',
  contactBlocked: 'You blocked a contact',
  rulesChanged: 'Your rules were updated',
} as const;
