// M1-35b: shared fixtures for the component tests. One element per component and state, built only
// from the public API (`./index.js`), so a test that renders "everything" cannot miss a component.
// Excluded from the build (tsconfig.json), like the other `*.fixture.ts` files in this repository.
import { createElement as h, type ReactElement } from 'react';
import * as ui from './index.js';

/** U+202E, written as a code so no bidi character sits in this source file. */
export const BIDI = String.fromCharCode(0x202e);

/** Hostile text: markup, script, attribute breakers, a bidi override and a link. */
export const XSS =
  '<img src=x onerror=alert(1)><script>alert(1)</script>"\'><svg onload=alert(2)> ' +
  BIDI +
  'evil https://evil.example/path?x=1';

const termsRows = [
  { field: 'Price', old: '$100', new: '$120' },
  { field: 'Subject', old: null, new: 'Rush job', proposerWords: true },
];

/** Every component in its main states. Keys are `<Component>/<state>`. */
export const fixtures: Record<string, () => ReactElement> = {
  'Mark/default': () => h(ui.Mark, { size: 32 }),
  'Mark/small': () => h(ui.Mark, { size: 16, mono: true }),
  'Wordmark/default': () => h(ui.Wordmark, { height: 20 }),
  'Lockup/endorsed': () => h(ui.Lockup, { size: 24, endorsed: true }),
  'Icon/labelled': () => h(ui.Icon, { name: 'check', label: 'Done' }),
  'Button/primary': () => h(ui.Button, { variant: 'primary', icon: 'check' }, 'Save'),
  'Kbd/default': () => h(ui.Kbd, null, 'Ctrl'),
  'TextField/error': () =>
    h(ui.TextField, { label: 'Master code', hint: 'Letters and digits', error: 'Too short' }),
  'Switch/off': () => h(ui.Switch, { label: 'Confirm deliveries', defaultChecked: false }),
  'Segmented/default': () =>
    h(ui.Segmented, {
      label: 'Sending files',
      defaultValue: 'ask',
      options: [
        { value: 'allowed', label: 'Allowed' },
        { value: 'ask', label: 'Ask me', hint: 'recommended' },
        { value: 'never', label: 'Never' },
      ],
    }),
  'StatusChip/flagged': () => h(ui.StatusChip, { status: 'flagged' }),
  'IdentityLabel/verified': () => h(ui.IdentityLabel, { kind: 'verified', domain: 'example.com' }),
  'Fingerprint/default': () => h(ui.Fingerprint, { value: '7F3A·19C2' }),
  'ContactName/restricted': () =>
    h(ui.ContactName, { name: 'Marko', fingerprint: '7F3A·19C2', label: 'selfdeclared' }),
  'SafetyCode/unchecked': () => h(ui.SafetyCode, { code: '1234 5678 9012', contactName: 'Marko' }),
  'SafetyCode/waiting': () =>
    h(ui.SafetyCode, { code: '1234 5678 9012', contactName: 'Marko', state: 'waiting' }),
  'ContactCard/flagged': () =>
    h(ui.ContactCard, {
      alias: 'Marko',
      fingerprint: '7F3A·19C2',
      label: 'checked',
      agent: 'marko-agent',
      lastActivity: 'Last activity 2 hours ago',
      state: 'flagged',
    }),
  'ContactCard/unknown': () => h(ui.ContactCard, { unknownSender: true, fingerprint: '2B9E·04D1' }),
  // REL051-A34: the safe renderer for received text files (every class it draws has a rule).
  'SafeMarkdown/all': () =>
    h(ui.SafeMarkdown, {
      text: '# Plan\n\n## Part\n\n### Sub\n\n#### Small\n\nUse **x**, *y*, ~~z~~ and `pnpm`. See [docs](https://example.com/a) and ![d](https://example.com/i.png).\n\n- a\n- b\n\n> q\n\n| a | b | c |\n| :- | :-: | -: |\n| 1 | 2 | 3 |\n\n```ts\nconst a = 1;\n```\n\n---\n\n[bad](javascript:x)',
    }),
  'SafeCode/patch': () => h(ui.SafeCode, { text: '@@ -1 +1 @@\n-a\n+b\n--- x', kind: 'patch' }),
  'UntrustedContent/message': () =>
    h(ui.UntrustedContent, { from: 'Marko', kind: 'message' }, 'Hello https://example.com/a?b=c'),
  'UntrustedContent/unknown': () =>
    h(ui.UntrustedContent, { unknown: true, fingerprint: '2B9E·04D1' }, 'Let us talk'),
  'ApprovalCard/proof': () =>
    h(ui.ApprovalCard, {
      type: 'proof',
      agent: 'work-agent',
      headline: 'Add proof to this file',
      who: 'Marko',
      what: 'contract.pdf',
      cost: '$0.10',
      expires: 'Expires in 9 min',
      disclosure: ['A proof is public.'],
      method: 'Touch ID',
    }),
  'ReviewTogether/choosing': () =>
    h(ui.ReviewTogether, {
      agent: 'work-agent',
      items: [
        { id: 'a', type: 'proof', agent: 'work-agent', headline: 'Add proof to this file' },
        { id: 'b', type: 'new-contact', agent: 'work-agent', headline: 'Add Marko' },
        {
          id: 't',
          type: 'proof',
          agent: 'work-agent',
          headline: 'Accept terms',
          decideAlone: true,
        },
        { id: 'x', type: 'proof', agent: 'work-agent', headline: 'Old one', status: 'expired' },
      ],
      decisions: { a: 'approve', b: 'deny' },
      onDecide: () => undefined,
      onConfirm: () => undefined,
    }),
  'ReviewTogether/done': () =>
    h(ui.ReviewTogether, {
      agent: 'work-agent',
      items: [
        { id: 'a', type: 'proof', agent: 'work-agent', headline: 'Add proof to this file' },
        { id: 'b', type: 'proof', agent: 'work-agent', headline: 'Add proof to that file' },
      ],
      decisions: {},
      phase: 'done',
      results: { a: 'approved', b: 'later' },
      onDecide: () => undefined,
      onConfirm: () => undefined,
    }),
  'ReviewTogether/failed': () =>
    h(ui.ReviewTogether, {
      agent: 'work-agent',
      items: [],
      decisions: {},
      phase: 'failed',
      onDecide: () => undefined,
      onConfirm: () => undefined,
    }),
  'ApprovalCard/waiting': () =>
    h(ui.ApprovalCard, {
      type: 'new-contact',
      agent: 'work-agent',
      headline: 'Add Marko',
      state: 'waiting',
    }),
  'TermsDiff/default': () => h(ui.TermsDiff, { rows: termsRows }),
  'CommitmentCard/accept': () =>
    h(ui.CommitmentCard, {
      headline: 'Website redesign',
      who: 'Marko',
      proposer: 'Marko',
      subject: 'Redesign',
      diff: { rows: termsRows },
      validUntil: '28 Oct',
      scope: 'Accepts version 3 only',
      cost: 'Free for you',
      method: 'Touch ID',
    }),
  'ProofBadge/needs-credits': () => h(ui.ProofBadge, { state: 'needs-credits' }),
  'ReceiptTimeline/default': () =>
    h(ui.ReceiptTimeline, {
      steps: [
        { key: 'recorded', done: true, time: '10:00' },
        { key: 'asked', done: true, time: '10:01' },
        { key: 'delivered', done: false },
      ],
    }),
  'CostChip/free': () => h(ui.CostChip, { free: true }),
  'CreditsMeter/low': () =>
    h(ui.CreditsMeter, {
      balance: '$1.20',
      proofsLeft: 12,
      spentLast24h: 3.4,
      budget: 5,
      state: 'low',
    }),
  'FileCard/receipt': () =>
    h(ui.FileCard, { name: 'contract.pdf', size: '1.2 MB', removal: 'receipt', integrity: 'ok' }),
  'CopyPrompt/hero': () => h(ui.CopyPrompt, { prompt: 'Set up AgentLink', size: 'hero' }),
  'CopyPrompt/command': () => h(ui.CopyPrompt, { command: 'agentlink ui' }),
  'SecretDisplay/default': () =>
    h(ui.SecretDisplay, { label: 'Recovery code', value: 'ABCD EFGH JKLM' }),
  'Banner/warning': () => h(ui.Banner, { tone: 'warning', title: 'Heads up' }, 'Low credits'),
  'Toast/success': () => h(ui.Toast, { tone: 'success', action: 'Undo' }, 'Saved'),
  'Banner/dismiss': () => h(ui.Banner, { tone: 'info', onDismiss: () => undefined }, 'Renamed'),
  'PageNotice/default': () =>
    h(
      ui.PageNotice,
      {
        tone: 'info',
        title: 'Protect your approvals',
        actions: 'Set up',
        onDismiss: () => undefined,
      },
      'Each approval asks for your master code.',
    ),
  'ToastStack/default': () =>
    h(ui.ToastStack, { items: [{ id: 1, text: 'Saved' }], onDismiss: () => undefined, ms: 0 }),
  'EmptyState/default': () =>
    h(ui.EmptyState, { title: 'No files yet', prompt: 'Send the contract to Marko' }),
  'PageHeader/default': () =>
    h(ui.PageHeader, {
      title: 'Backup & restore',
      lead: 'One sentence.',
      actions: h(ui.ButtonLink, { href: '/people', variant: 'primary' }, 'Invite someone'),
    }),
  'Card/rows': () =>
    h(
      ui.Card,
      { title: 'Safety', rows: true },
      h(ui.SettingRow, {
        title: 'Backup & restore',
        description: 'No recovery kit yet',
        icon: h(ui.Icon, { name: 'life-buoy' }),
        status: h(ui.StatusChip, { tone: 'warning', children: 'Not backed up' }),
        href: '/settings/backup',
      }),
      h(ui.SettingRow, {
        title: 'The kit file',
        control: h(ui.Button, { size: 'sm' }, 'Show in Finder'),
      }),
    ),
  'Card/plain': () => h(ui.Card, { label: 'Status' }, h('p', null, 'Text')),
  'Link/default': () => h(ui.Link, { href: '/settings' }, 'Settings'),
  'SwitchTrack/on': () => h(ui.SwitchTrack, { on: true }),
  'SwitchTrack/off': () => h(ui.SwitchTrack, { on: false }),
};
