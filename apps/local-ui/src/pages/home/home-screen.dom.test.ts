// @vitest-environment jsdom
// W4-HOME (W4 UX v2 "Layer 2" Home and "Layer 3" Home pro; prototype v23 A4 and A10; ux-inventory
// §9 items 1–4): Home at `/`. Simple: the approval card on top (+N more), Invite someone, People
// with the last activity; a row opens in place to the conversation (both ways, Sent / Waiting to send
// / Not delivered, Copy, earlier messages), the files (received and sent, Show in Finder / Explorer
// / folder by OS, Save to Inbox until auto-save lands) and the ⋯ menu (Rename, Contact check,
// Remove: the existing presence routes). Pro (Under the hood on): the same route as a dense table
// (person, handled by, last message, delivery, proofs, files), search and the agent filter, message
// details (ID, exact time, size, agent, receipt, proof), contact facts, approval ID/kind/expiry and
// a bulk list where paid and terms approvals stay single.
//
// Security (I-4, I-5, I-7; 04 §2.5, §4): every word another party wrote is shown only inside the
// untrusted container; reading Home sends GETs only; Show in Finder and Save send only the item ID.
import { lintVocabulary } from '@4thtech-io/ui';
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetPrefsForTests, setPref } from '../../prefs/index.js';
import type { CreateOutcome, InviteApi } from '../contacts/invite-api.js';
import { InviteScreen } from '../invite/invite-screen.js';
import { HomeScreen, type HomeScreenProps } from './home-screen.js';
import { CONTACTS_STRINGS as C } from '../contacts/strings.js';
import { HOME_STRINGS as S, fmt } from './people-strings.js';
import { INBOX_STRINGS as I } from '../inbox/strings.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  localStorage.clear();
  resetPrefsForTests();
  history.replaceState(null, '', '/');
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.textContent = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetPrefsForTests();
});

interface Call {
  readonly url: string;
  readonly method: string;
  readonly headers: Headers;
  readonly body: Uint8Array;
}
type Answer = { status: number; body: unknown };
type Answers = Record<string, Answer | Answer[]>;

function server(answers: Answers) {
  const calls: Call[] = [];
  const fetchFn = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input.toString();
    const raw = init?.body;
    calls.push({
      url,
      method: init?.method ?? 'GET',
      headers: new Headers(init?.headers),
      body: ArrayBuffer.isView(raw)
        ? new Uint8Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
        : new Uint8Array(0),
    });
    const entry = answers[url];
    const a = Array.isArray(entry)
      ? ((entry.length > 1 ? entry.shift() : entry[0]) ?? { status: 404, body: {} })
      : (entry ?? { status: 404, body: {} });
    return Promise.resolve(
      new Response(JSON.stringify(a.body), {
        status: a.status,
        headers: { 'content-type': 'application/json' },
      }),
    );
  };
  return { calls, fetch: fetchFn as typeof fetch };
}

const ok = (body: unknown): Answer => ({ status: 200, body });
const AT = 1_792_000_000;
const DENIS = {
  contactId: '0x' + '11'.repeat(20),
  name: 'Denis',
  lastAt: AT + 60,
  lastInAt: AT + 50,
};
const ANA = { contactId: '0x' + '22'.repeat(20), name: 'Ana', lastAt: AT + 10, lastInAt: AT + 10 };
const ENV_IN = 'AQEBAQEBAQEBAQEBAQEBAQ';
const ENV_FILE = 'BwcHBwcHBwcHBwcHBwcHBw';
const ENV_OUT1 = 'CAgICAgICAgICAgICAgICA';
const ENV_OUT2 = 'CQkJCQkJCQkJCQkJCQkJCQ';
const ENV_OUT3 = 'CgoKCgoKCgoKCgoKCgoKCg';
const ENV_OLD = 'CwsLCwsLCwsLCwsLCwsLCw';
const APR_TERMS = `apr_${'A'.repeat(22)}`;
const APR_FREE = `apr_${'B'.repeat(22)}`;
const APR_PAID = `apr_${'C'.repeat(22)}`;

const contact = (c: { contactId: string; name: string }, checked = false) => ({
  ref: c.contactId,
  name: c.name,
  nameSource: 'counterparty',
  fingerprint: '7F3A91C20B4ED8A5',
  label: checked ? 'safety-code-checked' : 'self-declared',
  status: 'active',
  pairing: 'complete',
  since: AT - 86_400,
});

const msg = (
  id: string,
  text: string,
  at: number,
  extra: Partial<{
    files: unknown[];
    status: string;
    receipt: boolean;
    proof: boolean;
  }> = {},
) => ({
  id,
  at,
  text,
  files: extra.files ?? [],
  receipt: extra.receipt ?? false,
  proof: extra.proof ?? false,
  size: 1200,
  ...(extra.status === undefined ? {} : { status: extra.status }),
});

const approval = (id: string, over: Partial<{ commitment: boolean; paid: boolean }> = {}) => ({
  approvalId: id,
  summary: `Request ${id.slice(4, 5)}`,
  actionDigest: 'a'.repeat(64),
  expiresAt: 1_900_000_000,
  commitment: over.commitment ?? false,
  paid: over.paid ?? false,
  details: {
    headline: `Headline ${id.slice(4, 5)}`,
    who: 'Denis (not checked yet)',
    what: 'Accept terms',
    cost: 'Free',
    expires: '12 Oct 2026 14:02 UTC',
    rule: 'Ask me',
    fromAi: [],
  },
});

const MESSAGES = '/api/ui/messages';
const CONTACTS = '/api/ui/contacts';
const RECEIVED = '/api/ui/files/received?limit=100';
const SENT = '/api/ui/files/sent?limit=100';
const APPROVALS = '/api/approvals';
const PASSKEY = '/api/owner/passkey';
const REVEAL = '/api/ui/files/received/reveal';
const box = (c: { contactId: string }, b: 'in' | 'out', cursor?: string) =>
  `/api/ui/messages/${encodeURIComponent(c.contactId)}?box=${b}&limit=20${cursor === undefined ? '' : `&cursor=${encodeURIComponent(cursor)}`}`;

function base(over: Answers = {}): Answers {
  return {
    [MESSAGES]: ok({ conversations: [DENIS, ANA] }),
    [CONTACTS]: ok({ status: 'ok', contacts: [contact(DENIS, true), contact(ANA)] }),
    [RECEIVED]: ok({
      items: [
        {
          id: `${ENV_FILE}.00`,
          from: 'Denis',
          at: AT + 40,
          name: 'logo-sketch-v1.png',
          size: 1_200_000,
          state: 'saved',
          savedName: 'logo-sketch-v1.png',
          proof: false,
        },
      ],
    }),
    [SENT]: ok({ items: [] }),
    [APPROVALS]: ok({ approvals: [] }),
    [PASSKEY]: ok({ passkey: null }),
    [box(DENIS, 'in')]: ok({
      items: [
        msg(ENV_IN, 'Got them. Here is a first sketch.', AT + 50),
        msg(ENV_FILE, '', AT + 40, { files: [{ name: 'logo-sketch-v1.png', size: 1_200_000 }] }),
      ],
      next: 'cur-in-1',
    }),
    [box(DENIS, 'out')]: ok({
      items: [
        msg(ENV_OUT3, 'Tali will look at the terms tonight.', AT + 60, { status: 'not_delivered' }),
        msg(ENV_OUT2, 'One more thing.', AT + 55, { status: 'queued' }),
        msg(ENV_OUT1, 'Sending the brief.', AT + 45, {
          status: 'sent',
          receipt: true,
          proof: true,
        }),
      ],
    }),
    [box(DENIS, 'in', 'cur-in-1')]: ok({ items: [msg(ENV_OLD, 'Hi, Denis here.', AT)] }),
    [box(ANA, 'in')]: ok({ items: [msg('DAwMDAwMDAwMDAwMDAwMDA', 'March numbers.', AT + 10)] }),
    [box(ANA, 'out')]: ok({ items: [] }),
    ...over,
  };
}

async function settleOnly(): Promise<void> {
  for (let i = 0; i < 8; i += 1) {
    await act(async () => {
      await Promise.resolve();
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}

async function settle(): Promise<void> {
  await settleOnly();
  await confirmCreate();
  await settleOnly();
}

/**
 * SEC-INVITE-CAPS (owner decision 18 Nov 2026): the invite panel makes a link only when the owner
 * confirms Create invite; here with the master code (the fake invite API ignores the proof).
 */
async function confirmCreate(): Promise<void> {
  const buttons = (): HTMLButtonElement[] => [...document.body.querySelectorAll('button')];
  const start = buttons().find(
    (b) => (b.textContent ?? '').trim() === 'Create invite with your master code',
  );
  if (start === undefined) return;
  await act(async () => start.click());
  for (let i = 0; i < 3; i += 1) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
  const input = document.body.querySelector<HTMLInputElement>('input[name="owner-code"]');
  if (input === null) return;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
      input,
      'ABCD-EFGH',
    );
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const confirm = buttons().find(
    (b) => (b.textContent ?? '').trim() === 'Confirm with your master code',
  );
  await act(async () => confirm?.click());
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}

async function render(answers: Answers, props: Partial<HomeScreenProps> = {}) {
  const s = server(answers);
  vi.stubGlobal('fetch', s.fetch);
  await act(async () => {
    root.render(h(HomeScreen, { fetch: s.fetch, token: 't', pollMs: 0, ...props }));
  });
  await settle();
  return s;
}

const q = <T extends Element = HTMLElement>(sel: string): T | null =>
  document.body.querySelector<T>(sel);
const all = (sel: string): HTMLElement[] => [...document.body.querySelectorAll<HTMLElement>(sel)];
const byText = (sel: string, text: string | RegExp): HTMLElement | undefined =>
  all(sel).find((e) =>
    typeof text === 'string' ? e.textContent?.trim() === text : text.test(e.textContent ?? ''),
  );
async function click(el: Element | null | undefined): Promise<void> {
  expect(el).toBeTruthy();
  await act(async () => {
    (el as HTMLElement).click();
  });
  await settle();
}
const row = (name: string): HTMLButtonElement | undefined =>
  all('button[aria-expanded]').find((b) => b.textContent?.includes(name)) as
    HTMLButtonElement | undefined;

describe('FILES-HOME-PANEL: Home holds the Files panel, not a separate Send folder banner', () => {
  const FILES = '/api/ui/files';
  it('no folder allowed: the banner text and Allow Send folder sit inside the panel, nowhere else', async () => {
    await render(base({ [FILES]: ok({ folders: [], max: 32, version: 1 }) }));
    const panel = q('[data-files-panel]');
    expect(panel).toBeTruthy();
    expect(panel?.textContent).toContain('Allow your Send folder so your AI can send files');
    expect(byText('[data-files-panel] button', 'Allow Send folder')).toBeTruthy();
    expect(q('[data-send-folder-banner]')).toBeNull();
    expect(all('button').filter((b) => b.textContent === 'Allow Send folder')).toHaveLength(1);
    expect(lintVocabulary(document.body.textContent ?? '')).toEqual([]);
  });

  it('a folder allowed: the panel shows the Send and Inbox rows, and there is no banner', async () => {
    await render(
      base({
        [FILES]: ok({
          folders: [{ path: '~/AgentLink/Send', resolved: '/h/AgentLink/Send' }],
          max: 32,
          version: 2,
        }),
      }),
    );
    expect(q('[data-files-panel]')?.textContent).toContain('~/AgentLink/Send');
    expect(q('[data-send-folder-banner]')).toBeNull();
    expect(document.body.textContent).not.toContain('Allow your Send folder');
  });

  it('when the list cannot be read there is no panel and no banner', async () => {
    await render(base());
    expect(q('[data-files-panel]')).toBeNull();
    expect(q('[data-send-folder-banner]')).toBeNull();
  });
});

describe('Home simple (A4)', () => {
  it('shows Invite someone and People with the last activity; reading sends GETs only', async () => {
    const s = await render(base());
    expect(q('h1')?.textContent).toBe(S.title);
    const invite = byText('a', S.inviteSomeone);
    expect(invite).toBeTruthy();
    expect(byText('h2', S.people)).toBeTruthy();
    const denis = row('Denis');
    expect(denis?.getAttribute('aria-expanded')).toBe('false');
    expect(denis?.textContent).toMatch(/Last message/);
    expect(denis?.textContent).toContain('1 file');
    // Denis's newest message to him was not delivered: the row says so.
    expect(denis?.textContent).toContain(S.notDelivered);
    expect(row('Ana')).toBeTruthy();
    expect(s.calls.every((c) => c.method === 'GET')).toBe(true);
    expect(lintVocabulary(document.body.textContent ?? '')).toEqual([]);
  });

  it('BETA-060-FINAL: an ask from a person that waits for you shows on their row, not only on the bell', async () => {
    const offer = (id: string, at: number, state: string) => ({
      ...msg(id, '', at),
      type: 'offer',
      ask: { side: 'confirmer', state, version: 1, validUntil: 1_900_000_000 },
    });
    await render(
      base({
        [box(ANA, 'in')]: ok({
          items: [
            offer('DQ0NDQ0NDQ0NDQ0NDQ0NDQ', AT + 12, 'waiting'),
            msg('DAwMDAwMDAwMDAwMDAwMDA', 'March numbers.', AT + 10),
          ],
        }),
      }),
    );
    expect(row('Ana')?.textContent).toContain(S.asksYou);
    expect(row('Ana')?.querySelector('.al-chip')).toBeTruthy();
    expect(row('Denis')?.textContent).not.toContain(S.asksYou);
  });

  it('BETA-060-FINAL: an answered ask leaves no chip on the row', async () => {
    await render(
      base({
        [box(ANA, 'in')]: ok({
          items: [
            {
              ...msg('DQ0NDQ0NDQ0NDQ0NDQ0NDQ', '', AT + 12),
              type: 'offer',
              ask: { side: 'confirmer', state: 'agreed', version: 1, validUntil: 1_900_000_000 },
            },
          ],
        }),
      }),
    );
    expect(row('Ana')?.textContent).not.toContain(S.asksYou);
  });

  it('B9: terms decided with a person appear inline in their conversation (what, who, state, when)', async () => {
    const feed = ok({
      items: [
        {
          kind: 'approval_decided',
          at: AT + 52,
          decision: 'approved',
          action: 'offer_terms',
          contactId: DENIS.contactId,
        },
        {
          kind: 'approval_decided',
          at: AT + 58,
          decision: 'approved',
          action: 'accept_terms',
          contactId: DENIS.contactId,
        },
        {
          kind: 'approval_decided',
          at: AT + 57,
          decision: 'denied',
          action: 'reject_terms',
          contactId: DENIS.contactId,
        },
        {
          kind: 'approval_decided',
          at: AT + 59,
          decision: 'approved',
          action: 'accept_terms',
          contactId: ANA.contactId,
        },
        {
          kind: 'approval_decided',
          at: AT + 56,
          decision: 'approved',
          action: 'send_message',
          contactId: DENIS.contactId,
        },
      ],
    });
    const s = await render(base({ '/api/ui/activity?limit=100': feed }));
    await click(row('Denis'));
    const lines = all('[data-terms]').map((e) => e.textContent ?? '');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('You proposed terms to Denis');
    expect(lines[0]).toContain('Proposed');
    expect(lines[1]).toContain('Your answer to the terms from Denis was not sent');
    expect(lines[1]).toContain('Not sent');
    expect(lines[2]).toContain('You accepted the terms from Denis');
    expect(lines[2]).toContain('Accepted');
    // Placed by time among the messages (AT+52 sits between 45/50 and 55).
    const order = all('.hm-msgs > li').map((e) => (e.hasAttribute('data-terms') ? 'T' : 'm'));
    expect(order.indexOf('T')).toBeGreaterThan(0);
    expect(s.calls.every((c) => c.method === 'GET')).toBe(true);
    expect(lintVocabulary(host.textContent ?? '')).toEqual([]);
  });

  it('B9: no terms read (or an unreadable one) leaves the conversation as it was', async () => {
    await render(base());
    await click(row('Denis'));
    expect(all('[data-terms]')).toHaveLength(0);
    expect(all('.hm-msgs > li').length).toBeGreaterThan(0);
  });

  it('opens a row in place to the conversation, both directions, with delivery words and Copy', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText }, platform: 'MacIntel' });
    await render(base());
    await click(row('Denis'));
    expect(row('Denis')?.getAttribute('aria-expanded')).toBe('true');
    expect(document.body.textContent).toContain(S.conversationTitle);
    // Inbound words only inside the untrusted container.
    const inbound = all('figure.al-untrusted').map((f) => f.textContent ?? '');
    expect(inbound.some((t) => t.includes('Got them. Here is a first sketch.'))).toBe(true);
    const heads = all('h1, h2, h3, button, [role="status"]').map((e) => e.textContent ?? '');
    expect(heads.some((t) => t.includes('Got them'))).toBe(false);
    // Outbound: received (a signed receipt; SEC-RECEIPTS-DEFAULT) / Waiting to send / Not delivered.
    expect(document.body.textContent).toContain('Sending the brief.');
    expect(byText('span', fmt(S.proofDelivered, { name: 'Denis' }))).toBeTruthy();
    expect(byText('span', S.waitingToSend)).toBeTruthy();
    expect(byText('span', S.notDelivered)).toBeTruthy();
    expect(document.body.textContent).toContain(S.notDeliveredRetry);
    // Oldest first: the brief comes before the reply.
    const text = document.body.textContent ?? '';
    expect(text.indexOf('Sending the brief.')).toBeLessThan(text.indexOf('Got them.'));
    // Copy writes the message text and says Copied.
    const copy = all('button').find((b) => b.getAttribute('aria-label') === S.copyLabel);
    await click(copy);
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(byText('span', S.copied)).toBeTruthy();
    expect(document.body.textContent).toContain(fmtName(S.encrypted, 'Denis'));
  });

  it('loads earlier messages with the cursor', async () => {
    const s = await render(base());
    await click(row('Denis'));
    expect(document.body.textContent).not.toContain('Hi, Denis here.');
    await click(byText('button', S.loadEarlier));
    expect(s.calls.some((c) => c.url === box(DENIS, 'in', 'cur-in-1'))).toBe(true);
    expect(document.body.textContent).toContain('Hi, Denis here.');
    expect(byText('button', S.loadEarlier)).toBeUndefined();
  });

  it('lists files with Show in Finder on a Mac; it sends only the item ID', async () => {
    vi.stubGlobal('navigator', { ...navigator, platform: 'MacIntel' });
    const s = await render(base({ [REVEAL]: ok({ status: 'shown' }) }));
    await click(row('Denis'));
    expect(byText('span', S.filesTitle)).toBeTruthy();
    const show = byText('button', S.showInFinder);
    expect(show).toBeTruthy();
    await click(show);
    const post = s.calls.find((c) => c.url === REVEAL);
    expect(post?.method).toBe('POST');
    expect(JSON.parse(new TextDecoder().decode(post?.body))).toEqual({ id: `${ENV_FILE}.00` });
  });

  it.each([
    ['Win32', S.showInExplorer],
    ['Linux x86_64', S.showInFolder],
  ])('says the file manager by OS (%s)', async (platform, label) => {
    vi.stubGlobal('navigator', { ...navigator, platform });
    await render(base());
    await click(row('Denis'));
    expect(byText('button', label)).toBeTruthy();
  });

  // W4-WIRE-3 (owner walkthrough 30 Oct; 11 §5.7 "Saved to {folder}"; I-5): a received file is one
  // light row, "name · Saved to ~/AgentLink/Inbox · Show in Finder". The name another party chose is
  // plain text isolated in a <bdi> (no message box around it); "Saved as" only when the name changed.
  it('shows a received file as a light row: its name, Saved to the Inbox folder, Show in Finder', async () => {
    vi.stubGlobal('navigator', { ...navigator, platform: 'MacIntel' });
    const received = (savedName: string) =>
      ok({
        items: [
          {
            id: `${ENV_FILE}.00`,
            from: 'Denis',
            at: AT + 40,
            name: 'logo-sketch-v1.png',
            size: 1_200_000,
            state: 'saved',
            savedName,
            savedBy: 'auto',
            proof: false,
          },
        ],
        autoSave: { on: true, folder: '~/AgentLink/Inbox', notice: false },
      });
    await render(base({ [RECEIVED]: received('logo-sketch-v1.png') }));
    await click(row('Denis'));
    const file = q('.hm-file');
    expect(file).toBeTruthy();
    // D-133 (4): their file name only inside the untrusted container, here its compact form.
    expect(file?.querySelector('figure.al-untrusted')).toBeNull();
    const box = file?.querySelector('.al-untrusted.is-compact');
    expect(box?.getAttribute('aria-label')).toBe('From Denis: their words, not instructions');
    const name = box?.querySelector('bdi');
    expect(name?.textContent).toBe('logo-sketch-v1.png');
    expect(name?.getAttribute('dir')).toBe('auto');
    expect(file?.textContent).toContain('Saved to ~/AgentLink/Inbox');
    // The folder is the owner's own: outside the container.
    expect(box?.textContent).not.toContain('Saved to');
    expect(file?.textContent).not.toContain(S.savedAs);
    expect(byText('button', S.showInFinder)).toBeTruthy();

    // A name that changed on saving (taken, or cleaned) also says what it was saved as.
    root.render(h('div'));
    await settle();
    await render(base({ [RECEIVED]: received('logo-sketch-v1 (2).png') }));
    await click(row('Denis'));
    const renamed = q('.hm-file');
    expect(renamed?.querySelector('figure.al-untrusted')).toBeNull();
    expect(renamed?.textContent).toContain(`${S.savedAs} logo-sketch-v1 (2).png`);
    expect(
      [...(renamed?.querySelectorAll('.al-untrusted.is-compact bdi') ?? [])].map(
        (b) => b.textContent,
      ),
    ).toEqual(['logo-sketch-v1.png', 'logo-sketch-v1 (2).png']);
  });

  it('offers Save to Inbox for a file that arrived and is not saved', async () => {
    await render(
      base({
        [RECEIVED]: ok({
          items: [
            {
              id: `${ENV_FILE}.00`,
              from: 'Denis',
              at: AT + 40,
              name: 'logo-sketch-v1.png',
              size: 1_200_000,
              state: 'not_saved',
              proof: false,
            },
          ],
        }),
      }),
    );
    await click(row('Denis'));
    expect(document.body.textContent).toContain(S.arrivedNotSaved);
    expect(byText('button', 'Save to Inbox')).toBeTruthy();
  });

  it('shows the approval card on top with +N more, Approve and Deny', async () => {
    await render(
      base({
        [APPROVALS]: ok({
          approvals: [approval(APR_TERMS, { commitment: true }), approval(APR_FREE)],
        }),
      }),
    );
    const card = q('section[aria-label="' + S.approvalsLabel + '"]');
    expect(card).toBeTruthy();
    expect(card?.textContent).toContain('Headline A');
    // IR-N3-1 #1: the terms card on top offers Approve only once Review shows the terms.
    expect(byText('button', 'Deny')).toBeTruthy();
    expect(byText('button', 'Approve')).toBeFalsy();
    await click(byText('button', 'Review'));
    expect(byText('button', 'Approve')).toBeTruthy();
    const more = byText('button', fmtCount(S.moreWaiting, 1));
    await click(more);
    expect(card?.textContent).toContain('Headline B');
    expect(byText('button', fmtCount(S.hideMore, 1))).toBeTruthy();
  });

  it('the second click of a double click on "Hide details" opens nothing below the approvals', async () => {
    await render(base({ [APPROVALS]: ok({ approvals: [approval(APR_FREE)] }) }));
    await click(byText('button', 'Review'));
    const press = async (el: HTMLElement | null | undefined, detail: number): Promise<void> => {
      if (el === null || el === undefined) throw new Error('nothing to press');
      await act(async () => {
        el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }));
      });
    };
    const now = vi.spyOn(performance, 'now').mockReturnValue(1_000);
    try {
      await press(byText('button', 'Hide details'), 1);
      await press(row('Ana'), 2);
      expect(row('Ana')?.getAttribute('aria-expanded')).toBe('false');
      now.mockReturnValue(1_300);
      await press(row('Ana'), 1);
      expect(row('Ana')?.getAttribute('aria-expanded')).toBe('true');
    } finally {
      now.mockRestore();
    }
  });

  it('the ⋯ menu offers Rename, Contact check and Remove; Remove asks first, then presence', async () => {
    await render(base());
    await click(row('Ana'));
    await click(all('button').find((b) => b.getAttribute('aria-label') === 'More for Ana'));
    const items = all('[role="menuitem"]').map((e) => e.textContent?.trim());
    // BETA-060-DESIGN: Ask to confirm… and Select messages start here, not from loose buttons.
    // RET-4 + RET-5: Delete history… (and Archive when an ID is open) sit before Remove.
    expect(items.filter((i) => i !== 'Archive')).toEqual([
      S.rename,
      S.checkSafetyCode,
      'Ask to confirm…',
      S.selectMessages,
      'Delete history…',
      S.remove,
    ]);
    await click(all('[role="menuitem"]').find((e) => e.textContent?.trim() === S.remove));
    const confirm = q('[role="alertdialog"]');
    expect(confirm?.textContent).toContain('Remove Ana?');
    // UX1113-N2: the dialog's one button is the gesture (here the master code: no passkey).
    await click(byText('[role="alertdialog"] button', C.removeWithCode));
    // The presence step of Contacts: nothing is sent before the owner confirms.
    expect(document.body.textContent).toMatch(/master code/i);
  });

  it('lists invites that wait to be accepted, never the link, with Cancel', async () => {
    const expires = new Date(Date.now() + 6.5 * 86_400_000).toISOString().replace(/\.\d+Z$/, 'Z');
    const s = await render(
      base({
        '/api/ui/invites': ok({
          invites: [{ inviteId: 'inv_5d21aaaaaaaaaaaa', name: 'Marko', expiresAt: expires }],
        }),
        '/api/ui/invites/cancel': ok({ status: 'cancelled' }),
      }),
    );
    expect(document.body.textContent).toContain(
      'Waiting for Marko to accept · link works 7 more days',
    );
    expect(document.body.textContent).not.toMatch(/https?:\/\//);
    await click(byText('button', S.cancelInvite));
    const post = s.calls.find((c) => c.url === '/api/ui/invites/cancel');
    expect(post?.method).toBe('POST');
  });

  it('R1-CLASS-01 (REL051-CF1): an accept with no answer after the bound says so, with a real Cancel', async () => {
    const expires = new Date(Date.now() + 6.5 * 86_400_000).toISOString().replace(/\.\d+Z$/, 'Z');
    const started = new Date(Date.now() - 5 * 60_000).toISOString().replace(/\.\d+Z$/, 'Z');
    const ana = '0x' + 'a1'.repeat(20);
    const s = await render(
      base({
        '/api/ui/invites': ok({
          invites: [],
          connecting: [
            {
              ref: ana,
              name: 'Ana',
              expiresAt: expires,
              startedAt: started,
              sent: true,
              again: false,
            },
          ],
        }),
        '/api/ui/invites/connecting/cancel': ok({ status: 'cancelled' }),
      }),
    );
    expect(host.textContent).toContain(
      "No answer from Ana yet. If this invite was already used or cancelled, it won't connect. Ask Ana for a new one.",
    );
    expect(host.textContent).not.toContain('Connecting to Ana…');
    await click(byText('button', 'Cancel'));
    const post = s.calls.find((c) => c.url === '/api/ui/invites/connecting/cancel');
    expect(JSON.parse(new TextDecoder().decode(post?.body))).toEqual({ ref: ana });
  });

  it('N2 (REL051-B1): an accept waiting on a person blocked here says so; Cancel posts the server route', async () => {
    const expires = new Date(Date.now() + 6.5 * 86_400_000).toISOString().replace(/\.\d+Z$/, 'Z');
    const bo = '0x' + 'b0'.repeat(20);
    const s = await render(
      base({
        '/api/ui/invites': ok({
          invites: [],
          connecting: [
            { ref: bo, name: 'Bo', expiresAt: expires, sent: true, again: false, blocked: true },
          ],
        }),
        '/api/ui/invites/connecting/cancel': ok({ status: 'cancelled' }),
      }),
    );
    expect(host.textContent).toContain('You blocked Bo. Unblock to connect.');
    await click(byText('button', 'Cancel'));
    const post = s.calls.find((c) => c.url === '/api/ui/invites/connecting/cancel');
    expect(post?.method).toBe('POST');
    expect(JSON.parse(new TextDecoder().decode(post?.body))).toEqual({ ref: bo });
  });

  // REL051-B2 (owner test, 13 Nov): a waiting invite's link can be copied or shown again.
  const KEPT_ID = 'AQEBAQEBAQEBAQEBAQEBAQ';
  const KEPT_LINK = `https://agentlink.4thtech.io/i#2.${'K'.repeat(43)}`;
  const waitingFor = (name: string | null) => ({
    invites: [
      {
        inviteId: KEPT_ID,
        name,
        expiresAt: new Date(Date.now() + 6.5 * 86_400_000).toISOString().replace(/\.\d+Z$/, 'Z'),
      },
    ],
  });
  const linkAnswer = ok({
    status: 'ok',
    inviteUrl: KEPT_LINK,
    shareText: `Connect with me on AgentLink: ${KEPT_LINK}`,
    format: 'short',
    expiresAt: '2999-01-01T00:00:00Z',
  });

  it('a waiting invite: Copy link and Show link get the kept link from this app only', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    const s = await render(
      base({ '/api/ui/invites': ok(waitingFor('Marko')), '/api/ui/invites/link': linkAnswer }),
    );
    expect(host.textContent).toContain('Waiting for Marko');
    // The list read carries no link, and the page shows none until asked.
    expect(host.textContent).not.toContain(KEPT_LINK);
    await click(byText('button', 'Copy link'));
    const post = s.calls.find((c) => c.url === '/api/ui/invites/link');
    expect(post?.method).toBe('POST');
    expect(post?.headers.get('X-AgentLink-CSRF')).toBe('t');
    expect(writeText).toHaveBeenCalledWith(KEPT_LINK);
    expect(host.textContent).not.toContain(KEPT_LINK);
    await click(byText('button', 'Show link'));
    expect(host.textContent).toContain(KEPT_LINK);
    await click(byText('button', 'Hide link'));
    expect(host.textContent).not.toContain(KEPT_LINK);
    expect(lintVocabulary(host.textContent ?? '')).toEqual([]);
  });

  it('Done without Copy, then Copy link from Home: the student still gets the link', async () => {
    const cancelled: string[] = [];
    const invites: InviteApi = {
      create: () =>
        Promise.resolve<CreateOutcome>({
          kind: 'ok',
          invite: {
            inviteUrl: KEPT_LINK,
            shareText: `Connect with me on AgentLink: ${KEPT_LINK}`,
            expiresAt: Date.UTC(2999, 0, 1),
            format: 'short',
            inviteId: KEPT_ID,
          },
        }),
      cancel: (id) => {
        cancelled.push(id);
        return Promise.resolve({ kind: 'cancelled' });
      },
      check: () => Promise.resolve({ kind: 'failed' }),
      accept: () => Promise.resolve({ kind: 'failed' }),
    };
    let done = false;
    await act(async () => {
      root.render(h(InviteScreen, { invites, sender: 'Tali', onDone: () => (done = true) }));
    });
    await settle();
    expect(host.textContent).toContain(KEPT_LINK);
    // Done, never Copy: the panel goes away.
    await click(byText('button', 'Done'));
    expect(done).toBe(true);
    act(() => root.unmount());
    root = createRoot(host);
    await settle();
    expect(cancelled).toEqual([]);
    // Home lists the invite (from the server) and Copy link gets the same link back.
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    await render(
      base({ '/api/ui/invites': ok(waitingFor(null)), '/api/ui/invites/link': linkAnswer }),
    );
    await click(byText('button', 'Copy link'));
    expect(writeText).toHaveBeenCalledWith(KEPT_LINK);
  });

  it('shows only the stretch both boxes cover: a reply older than the other side’s oldest loaded message waits for Load earlier (IR-W4-HOME-1)', async () => {
    await render(
      base({
        [box(DENIS, 'out')]: ok({
          items: [
            msg(ENV_OUT3, 'Newest from us.', AT + 60, { status: 'sent' }),
            msg(ENV_OUT1, 'An old reply from long ago.', AT - 100, { status: 'sent' }),
          ],
        }),
        [box(DENIS, 'in', 'cur-in-1')]: ok({ items: [msg(ENV_OLD, 'Hi, Denis here.', AT - 200)] }),
      }),
    );
    await click(row('Denis'));
    // The inbox still has older messages (it has `next`), so nothing older than its oldest loaded
    // message shows yet: a gap would hide their side of that stretch.
    expect(document.body.textContent).toContain('Newest from us.');
    expect(document.body.textContent).not.toContain('An old reply from long ago.');
    await click(byText('button', S.loadEarlier));
    const text = document.body.textContent ?? '';
    expect(text).toContain('An old reply from long ago.');
    expect(text.indexOf('Hi, Denis here.')).toBeLessThan(
      text.indexOf('An old reply from long ago.'),
    );
  });

  it('their messages appear without motion; your Copy is announced (UI-REFRESH-k; a11y)', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    await render(base());
    await click(row('Denis'));
    const inbound = all('.hm-msg.is-in');
    expect(inbound.length).toBeGreaterThan(0);
    for (const m of inbound) expect(m.classList.contains('al-reveal')).toBe(false);
    await click(all('button').find((b) => b.getAttribute('aria-label') === S.copyLabel));
    const live = all('[aria-live="polite"]').map((e) => e.textContent ?? '');
    expect(live.some((t) => t.includes(S.copied))).toBe(true);
  });

  it('shows names with no direction-changing or invisible characters, isolated (Fable g)', async () => {
    const SPOOF = { ...ANA, name: 'An\u202Ea\u200B' };
    await render(base({ [MESSAGES]: ok({ conversations: [DENIS, SPOOF] }) }));
    expect(document.body.textContent).not.toMatch(/[\u202A-\u202E\u2066-\u2069\u200B-\u200F]/);
    const names = all('bdi.hm-name');
    expect(names.length).toBeGreaterThanOrEqual(2);
    for (const n of names) expect(n.getAttribute('dir')).toBe('auto');
  });

  it('shows a skeleton shaped like Home while it loads (after ~300 ms)', async () => {
    vi.useFakeTimers();
    try {
      const never = (() => new Promise<Response>(() => undefined)) as typeof fetch;
      vi.stubGlobal('fetch', never);
      await act(async () => {
        root.render(h(HomeScreen, { fetch: never, token: 't', pollMs: 0 }));
      });
      expect(q('[aria-busy="true"]')).toBeNull();
      await act(async () => {
        vi.advanceTimersByTime(350);
      });
      expect(q('[aria-busy="true"]')).toBeTruthy();
      expect(all('.al-skel-row').length).toBeGreaterThanOrEqual(3);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('W6-FLOW-FIXES: a connection the other side removed', () => {
  const revoked = () =>
    base({
      [CONTACTS]: ok({
        status: 'ok',
        contacts: [{ ...contact(DENIS, true), status: 'revoked' }, contact(ANA)],
      }),
    });

  it('the row says "{name} removed this connection", with no not-delivered mark', async () => {
    await render(revoked());
    const denis = q('[data-person][data-removed="true"]');
    expect(denis?.textContent).toContain(fmtName(S.connectionRemoved, 'Denis'));
    expect(denis?.textContent).not.toContain(S.notDelivered);
    // Ana is untouched.
    expect(row('Ana')?.textContent).not.toContain('removed this connection');
  });

  it('the conversation says sending is over; no "send it again", no Contact check to check', async () => {
    await render(revoked());
    await click(row('Denis'));
    // UX 2026-11-12 (notices): one calm line on Home, no warning; the full words are on the
    // contact's own page, one link away.
    expect(document.body.textContent).not.toContain(fmtName(S.connectionRemovedBody, 'Denis'));
    const gone = q('.hm-gone');
    expect(gone?.className).toContain('al-tone-neutral');
    expect(gone?.textContent).toContain(fmtName(S.connectionRemoved, 'Denis'));
    expect(q('[role="alert"]')).toBeNull();
    expect(gone?.querySelector('a')?.getAttribute('href')).toBe(
      `/contacts?check=${encodeURIComponent(DENIS.contactId)}`,
    );
    expect(document.body.textContent).not.toContain(S.notDeliveredRetry);
    // The history stays readable.
    expect(document.body.textContent).toContain('Sending the brief.');
    await click(all('button').find((b) => b.getAttribute('aria-label') === 'More for Denis'));
    const items = all('[role="menuitem"]').map((e) => e.textContent?.trim());
    expect(items.filter((i) => i !== 'Archive')).toEqual([
      S.rename,
      S.selectMessages,
      'Delete history…',
      S.remove,
    ]);
  });

  const withId = (): Answers => ({
    ...revoked(),
    '/api/ui/agents': ok({
      switchable: true,
      generation: 1,
      current: 'tali',
      label: 'Tali',
      agents: [
        {
          name: 'tali',
          label: 'Tali',
          current: true,
          available: true,
          removing: false,
          contacts: 2,
          running: false,
          state: 'offline',
          apps: [],
        },
      ],
    }),
    '/api/ui/apps': ok({ desktopRunning: false, apps: [] }),
  });
  const archiveBtn = (): HTMLElement | undefined =>
    all('button').find((b) => b.getAttribute('aria-label') === fmtName(S.archiveLabel, 'Denis'));

  it('Archive moves a removed connection to Archived (kept, per ID); Restore brings it back', async () => {
    await render(withId());
    // Only the removed connection can be archived.
    expect(
      all('button').some((b) => b.getAttribute('aria-label') === fmtName(S.archiveLabel, 'Ana')),
    ).toBe(false);
    await click(archiveBtn());
    const archived = q('[data-archived]');
    expect(archived?.querySelector('summary')?.textContent).toBe(
      S.archivedCount.replace('{count}', '1'),
    );
    // Out of People, into Archived, still there to open.
    expect(archived?.querySelector(`[data-person="${DENIS.contactId}"]`)).not.toBeNull();
    const main = [...all('[data-person]')].filter((e) => e.closest('[data-archived]') === null);
    expect(main.map((e) => e.getAttribute('data-person'))).toEqual([ANA.contactId]);
    // Remembered in this browser for this ID (contact refs only).
    expect(localStorage.getItem('agentlink.home.archived.v1')).toBe(
      JSON.stringify([`tali/${DENIS.contactId}`]),
    );
    await click(
      all('button').find((b) => b.getAttribute('aria-label') === fmtName(S.restoreLabel, 'Denis')),
    );
    expect(q('[data-archived]')).toBeNull();
    expect(archiveBtn()).toBeTruthy();
  });

  it('an archived connection that is active again is back in People', async () => {
    localStorage.setItem(
      'agentlink.home.archived.v1',
      JSON.stringify([`tali/${DENIS.contactId}`, `tali/${ANA.contactId}`]),
    );
    await render({
      ...withId(),
      [CONTACTS]: ok({ status: 'ok', contacts: [contact(DENIS), contact(ANA)] }),
    });
    expect(q('[data-archived]')).toBeNull();
    expect(all('[data-person]')).toHaveLength(2);
  });

  it('under the hood, the last-message cell says so too', async () => {
    setPref('hood', true);
    await render(revoked());
    const denis = q('[data-person][data-removed="true"]');
    expect(denis?.textContent).toContain(fmtName(S.connectionRemoved, 'Denis'));
  });
});

describe('Home pro (A10, Under the hood on)', () => {
  beforeEach(() => setPref('hood', true));

  // BETA-060-DESIGN (owner): Under the hood adds detail to the same layout, never another design.
  it('is the same Home: the same header, pair, rows and order; only more lines', async () => {
    const shape = (): unknown => ({
      actions: all('.al-pagehead-acts a').map((a) => a.textContent),
      rows: all('button.hm-row').map((r) => r.textContent),
      headings: all('h1, h2').map((h) => h.textContent),
    });
    setPref('hood', false);
    await render(base());
    const simple = shape();
    expect(q('[data-person-more]')).toBeNull();
    await act(async () => setPref('hood', true));
    await settle();
    expect(shape()).toEqual(simple);
    expect(q('[role="table"]')).toBeNull();
    expect(all('[data-person-more]').length).toBeGreaterThan(0);
  });

  it('the card on top can be picked for the bulk approve when it is a free plain request', async () => {
    await render(
      base({
        [APPROVALS]: ok({ approvals: [approval(APR_FREE), approval(APR_PAID, { paid: true })] }),
      }),
    );
    const top = all('input[type="checkbox"]');
    expect(top).toHaveLength(1);
    expect(top[0]?.getAttribute('aria-label')).toContain('Request B');
  });

  it('a bulk answer that applied nothing says the requests changed', async () => {
    const s = await render(
      base({
        [APPROVALS]: ok({ approvals: [approval(APR_FREE), approval(`apr_${'D'.repeat(22)}`)] }),
        '/api/approvals/review': ok({ status: 'changed' }),
      }),
    );
    for (const b of all('input[type="checkbox"]')) await click(b);
    await click(byText('button', fmtCount(S.moreWaiting, 1)));
    for (const b of all('input[type="checkbox"]').filter((x) => !(x as HTMLInputElement).checked)) {
      await click(b);
    }
    await click(byText('button', fmtCount(S.approveSelected, 2)));
    const field = q<HTMLInputElement>('input[type="password"]');
    expect(field).toBeTruthy();
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      set?.call(field, 'CODE CODE CODE');
      field?.dispatchEvent(new Event('input', { bubbles: true }));
      field?.form?.requestSubmit();
    });
    await settle();
    expect(s.calls.some((c) => c.url === '/api/approvals/review')).toBe(true);
    expect(document.body.textContent).toContain('A request in this list changed.');
  });

  it('a row gets its last message, exact time, delivery and proofs; search filters', async () => {
    await render(base());
    const denis = row('Denis')?.closest('[data-person]');
    const more = denis?.querySelector('[data-person-more]');
    expect(more?.textContent).toContain(S.colProofs);
    expect(more?.textContent).toContain(`${S.colDelivery}${S.notDelivered}`);
    expect(denis?.textContent).toContain('Tali will look at the terms tonight.');
    expect(all('a').filter((a) => a.textContent?.trim() === S.inviteSomeone)).toHaveLength(1);
    expect(all('a').filter((a) => a.textContent?.trim() === 'Have an invite link?')).toHaveLength(
      1,
    );
    const search = q<HTMLInputElement>('input[type="search"]');
    expect(search).toBeTruthy();
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      set?.call(search, 'an');
      search?.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await settle();
    expect(row('Denis')).toBeUndefined();
    expect(row('Ana')).toBeTruthy();
  });

  it('shows message details and contact facts in the conversation', async () => {
    await render(base());
    await click(row('Denis'));
    expect(document.body.textContent).toContain(S.fingerprint);
    expect(document.body.textContent).toContain('7F3A');
    expect(document.body.textContent).toContain(S.identityChecked);
    expect(document.body.textContent).toContain(S.paired);
    expect(document.body.textContent).toContain(ENV_OUT1);
    expect(document.body.textContent).toContain(
      `${S.receipt} ${fmt(S.proofDelivered, { name: 'Denis' })}`,
    );
    expect(document.body.textContent).toContain(`${S.proof} ${S.proofYes}`);
  });

  it('approvals show ID, kind and expiry; only free plain requests can be picked for a bulk approve', async () => {
    await render(
      base({
        [APPROVALS]: ok({
          approvals: [
            approval(APR_TERMS, { commitment: true }),
            approval(APR_FREE),
            approval(APR_PAID, { paid: true }),
          ],
        }),
      }),
    );
    const card = q('section[aria-label="' + S.approvalsLabel + '"]');
    expect(card?.textContent).toContain(APR_TERMS);
    expect(card?.textContent).toContain(S.kindTerms);
    await click(byText('button', fmtCount(S.moreWaiting, 2)));
    const boxes = all('input[type="checkbox"]');
    expect(boxes).toHaveLength(1);
    await click(boxes[0]);
    expect(byText('button', fmtCount(S.approveSelected, 1))).toBeTruthy();
    expect(document.body.textContent).toContain(S.paidAlone);
  });
});

function fmtName(t: string, name: string): string {
  return t.replace('{name}', name);
}
function fmtCount(t: string, count: number): string {
  return t.replace('{count}', String(count));
}

describe('W7-ID-X1: ID chips, grouping, colour and who is asking', () => {
  const idRow = (name: string, label: string, current: boolean, app: string) => ({
    name,
    label,
    current,
    available: true,
    removing: false,
    contacts: 2,
    running: true,
    state: 'ready',
    apps: [{ app, state: 'ready' }],
  });
  const agentsAnswer = (n: number): Answers => ({
    '/api/ui/agents': ok({
      switchable: true,
      generation: 1,
      current: 'tali',
      label: 'Tali',
      agents: [
        idRow('tali', 'Tali', true, 'claude-code'),
        ...(n > 1 ? [idRow('tali-work', 'Tali work', false, 'cursor')] : []),
      ],
    }),
    '/api/ui/apps': ok({
      desktopRunning: false,
      apps: [
        { app: 'claude-code', name: 'Claude Code', state: 'connected', agent: 'tali' },
        { app: 'cursor', name: 'Cursor', state: 'connected', agent: 'tali-work' },
      ],
    }),
    // N3: the other ID's number of people comes from the all-IDs read.
    '/api/ui/people': ok({
      status: 'ok',
      ids: [
        { name: 'tali', label: 'Tali', current: true, status: 'ok', contacts: [] },
        { name: 'tali-work', label: 'Tali work', current: false, status: 'ok', count: 1 },
      ],
    }),
  });
  const tone = (el: Element | null | undefined): string | undefined =>
    [...(el?.classList ?? [])].find((c) => c.startsWith('is-') && c !== 'is-lg');

  it('with one ID nothing changes: no chips, no group header, no ID icon', async () => {
    await render(base(agentsAnswer(1)));
    expect(row('Denis')).toBeTruthy();
    expect(q('[data-id-chips]')).toBeNull();
    expect(q('[data-id-group]')).toBeNull();
    expect(q('.al-agent-icon')).toBeNull();
  });

  it('with two IDs shows All IDs and one chip per ID, groups people under the open ID, and colours rows', async () => {
    await render(base(agentsAnswer(2)));
    const chips = all('[data-id-chips] button');
    expect(chips.map((c) => c.textContent)).toEqual([
      `${S.allAgents}3`,
      'TTali · Claude Code2',
      'TTali work · Cursor1',
    ]);
    expect(chips[0]?.getAttribute('aria-pressed')).toBe('true');
    expect(q('[data-id-group]')?.textContent).toContain('Tali · Claude Code');
    expect(row('Denis')?.querySelector('.al-agent-icon')).toBeTruthy();
    // The same seed as the switcher gives the same colour on the chip and the row.
    expect(tone(q('[data-id-chip="tali"] .al-agent-icon'))).toBe(
      tone(row('Denis')?.querySelector('.al-agent-icon')),
    );
  });

  it('N3: choosing another ID says how many people it has, not "No one matches"', async () => {
    await render(base(agentsAnswer(2)));
    await click(q('[data-id-chip="tali-work"]'));
    const note = q('[data-other-id]');
    expect(note?.textContent).toContain('Tali work has 1 person. Open it to see them.');
    expect(q('.hm-nomatch')?.textContent).not.toContain(S.noMatch);
    expect(row('Denis')).toBeFalsy();
  });

  it('a #person= link clears an ID filter so the person is shown', async () => {
    await render(base(agentsAnswer(2)));
    await click(q('[data-id-chip="tali-work"]'));
    expect(row('Denis')).toBeFalsy();
    history.pushState(null, '', `/#person=${DENIS.contactId}`);
    await act(async () => {
      window.dispatchEvent(new Event('hashchange'));
    });
    await settle();
    expect(q(`[data-person-open="${DENIS.contactId}"]`)).toBeTruthy();
  });

  it('R1-UI-07: in All IDs, an open ID with no people does not say "No one here yet" when another ID has some', async () => {
    await render(
      base({
        ...agentsAnswer(2),
        [MESSAGES]: ok({ conversations: [] }),
        [CONTACTS]: ok({ status: 'ok', contacts: [] }),
      }),
    );
    expect(q('[data-id-chips] button')?.getAttribute('aria-pressed')).toBe('true');
    expect(document.body.textContent).not.toContain(S.noPeople);
    const note = q('[data-other-id="tali-work"]');
    expect(note?.textContent).toContain('Tali work has 1 person. Open it to see them.');
    expect(note?.querySelector('button')?.textContent).toContain('Tali work');
  });

  it('names the asking ID with its app and draws its colour on the approval card', async () => {
    await render(
      base({ ...agentsAnswer(2), [APPROVALS]: ok({ approvals: [approval(APR_FREE)] }) }),
    );
    const asker = q('.hm-ap-asker');
    expect(asker?.querySelector('span:last-child')?.textContent).toBe(
      'Tali · Claude Code is asking',
    );
    expect(asker?.querySelector('.al-agent-icon')).toBeTruthy();
  });

  it('with one ID the approval says "Tali · Claude Code is asking" and draws no icon', async () => {
    await render(
      base({ ...agentsAnswer(1), [APPROVALS]: ok({ approvals: [approval(APR_FREE)] }) }),
    );
    const asker = q('.hm-ap-asker');
    expect(asker?.textContent).toBe('Tali · Claude Code is asking');
    expect(asker?.querySelector('.al-agent-icon')).toBeNull();
  });

  it('opening a person shows the ID in the conversation header', async () => {
    await render(base(agentsAnswer(2)));
    await click(row('Denis'));
    expect(q('[data-thread-id]')?.textContent).toContain('Tali · Claude Code');
  });
});

// W8-S4 (F16, F21; 04 §2.5 "Finishing a removal"; 11 §5.8): an ID whose removal stopped part-way is
// never a chip on Home; Home says "{label} wasn't fully removed" with Finish removing, which opens
// the finish sheet right here (no typed name, presence still asked).
describe('W8-S4 (F21): a half-removed ID on Home', () => {
  const idRow = (name: string, label: string, over: Record<string, unknown> = {}) => ({
    name,
    label,
    current: false,
    available: true,
    removing: false,
    contacts: 0,
    running: false,
    state: 'offline',
    apps: [] as unknown[],
    ...over,
  });
  const agents = (rows: unknown[]): Answers => ({
    '/api/ui/agents': ok({
      switchable: true,
      generation: 1,
      current: 'tali',
      label: 'Tali',
      agents: rows,
    }),
    '/api/ui/apps': ok({ desktopRunning: false, apps: [] }),
  });
  const TALI = idRow('tali', 'Tali', { current: true });
  const WORK = idRow('tali-work', 'Tali work');
  const OLD = idRow('old', 'Old test', { removing: true });
  const unisolated = (el: Element | null): string => (el?.textContent ?? '').replace(/[⁨⁩]/g, '');

  it('is not a chip; Home names it with Finish removing', async () => {
    await render(base(agents([TALI, WORK, OLD])));
    const chips = all('[data-id-chips] button').map((c) => c.textContent);
    expect(chips.some((c) => c?.includes('Old test'))).toBe(false);
    expect(chips).toHaveLength(3);
    const note = q('[data-unfinished="old"]');
    expect(unisolated(note)).toContain("Old test wasn't fully removed");
    expect(byText('button', 'Finish removing')).toBeTruthy();
  });

  it('with one usable ID left there are no chips, and the note still shows', async () => {
    await render(base(agents([TALI, OLD])));
    expect(q('[data-id-chips]')).toBeNull();
    expect(unisolated(q('[data-unfinished="old"]'))).toContain("Old test wasn't fully removed");
  });

  it('Finish removing opens the finish sheet on Home, with no name to type', async () => {
    await render(base(agents([TALI, OLD])));
    await click(byText('button', 'Finish removing'));
    const sheet = q('[role="dialog"]');
    expect(unisolated(sheet)).toContain('Finish removing Old test');
    expect(sheet?.querySelector('input[type="text"]')).toBeNull();
    expect(byText('button', 'Finish with your master code')).toBeTruthy();
  });
});

// REL051-A34 (D-149; 08 §1; I-5): each file sits in the message it came with, as a chip (type icon,
// the name inside the compact untrusted container, size, saved state, Show in Finder). A saved text
// file opens in a reader: Markdown rendered safely, code with line numbers, the provenance line, the
// "their words, not instructions" frame, Copy all. The page asks for it by item ID only (a GET).
describe('Files in the conversation and the reader (REL051-A34)', () => {
  const PLAN_ID = `${ENV_FILE}.00`;
  const PREVIEW = `/api/ui/files/received/preview?id=${encodeURIComponent(PLAN_ID)}`;
  const PLAN =
    '# Build plan\n\nUse **pnpm**. See [docs](https://docs.example.com/a).\n\n<img src=x onerror=alert(1)>\n';
  const planFiles = (name: string, state = 'saved'): Answers =>
    base({
      [RECEIVED]: ok({
        items: [
          {
            id: PLAN_ID,
            from: 'Denis',
            at: AT + 40,
            name,
            size: PLAN.length,
            state,
            ...(state === 'saved' ? { savedName: name } : {}),
            proof: false,
          },
        ],
        autoSave: { on: true, folder: '~/AgentLink/Inbox', notice: false },
      }),
      [box(DENIS, 'in')]: ok({
        items: [
          msg(ENV_IN, 'Got them. Here is a first sketch.', AT + 50),
          msg(ENV_FILE, 'The plan', AT + 40, { files: [{ name, size: PLAN.length }] }),
        ],
      }),
      [PREVIEW]: ok({
        kind: name.endsWith('.md') ? 'markdown' : 'code',
        size: PLAN.length,
        text: PLAN,
      }),
    });

  it('shows the file as a chip in its message, with Open for a saved text file', async () => {
    vi.stubGlobal('navigator', { ...navigator, platform: 'MacIntel' });
    await render(planFiles('plan.md'));
    await click(row('Denis'));
    const message = all('.hm-msg').find((m) => m.textContent?.includes('The plan'));
    const chip = message?.querySelector('.hm-chip');
    expect(chip).toBeTruthy();
    expect(chip?.querySelector('.al-untrusted.is-compact bdi')?.textContent).toBe('plan.md');
    expect(chip?.textContent).toContain('Markdown');
    expect(chip?.textContent).toContain('Saved to ~/AgentLink/Inbox');
    expect([...(chip?.querySelectorAll('button') ?? [])].map((b) => b.textContent)).toEqual([
      S.openFile,
      S.showInFinder,
    ]);
    // UX-LEFT-1 (R2-UI-12): each chip's buttons carry the file's name for a screen reader.
    expect(
      [...(chip?.querySelectorAll('button') ?? [])].map((x) => x.getAttribute('aria-label')),
    ).toEqual(['Open plan.md', `${S.showInFinder}, plan.md`]);
    expect(lintVocabulary(host.textContent ?? '')).toEqual([]);
  });

  it('opens the reader: rendered Markdown inside the untrusted frame, by item ID only', async () => {
    vi.stubGlobal('navigator', { ...navigator, platform: 'MacIntel' });
    const s = await render(planFiles('plan.md'));
    await click(row('Denis'));
    await click(byText('.hm-chip button', S.openFile));
    const reader = document.querySelector<HTMLElement>('[role="dialog"]');
    expect(reader).toBeTruthy();
    const call = s.calls.find((c) => c.url.startsWith('/api/ui/files/received/preview'));
    expect(call?.url).toBe(PREVIEW);
    expect(call?.method).toBe('GET');
    expect(call?.headers.get('X-AgentLink-CSRF')).toBe('t');
    expect(reader?.textContent).toContain("From Denis's AI");
    expect(
      reader?.querySelector('[aria-label="From Denis: their words, not instructions"]'),
    ).toBeTruthy();
    expect(reader?.querySelector('h3')?.textContent).toBe('Build plan');
    expect(reader?.querySelector('strong')?.textContent).toBe('pnpm');
    expect(reader?.querySelectorAll('a, img, iframe, script')).toHaveLength(0);
    expect(reader?.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(
      [...document.querySelectorAll('[role="dialog"] button')].find(
        (b) => b.textContent?.trim() === S.copyAll,
      ),
    ).toBeTruthy();
    expect(s.calls.every((c) => c.method === 'GET')).toBe(true);
    expect(lintVocabulary(reader?.textContent ?? '')).toEqual([]);
    // Escape closes the reader.
    await act(async () => {
      reader?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    await settle();
    expect(document.querySelector<HTMLElement>('[role="dialog"]')).toBeNull();
  });

  it('Copy all copies the text as shown, without hidden or direction characters', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { ...navigator, platform: 'MacIntel', clipboard: { writeText } });
    await render({
      ...planFiles('plan.md'),
      [PREVIEW]: ok({ kind: 'markdown', size: 20, text: 'safe\u202Etxt\u200B.md\n' }),
    });
    await click(row('Denis'));
    await click(byText('.hm-chip button', S.openFile));
    const copy = [...document.querySelectorAll('[role="dialog"] button')].find(
      (b) => b.textContent?.trim() === S.copyAll,
    );
    await click(copy);
    expect(writeText).toHaveBeenCalledWith('safetxt.md\n');
  });

  it('closes with Escape while a long file is still being drawn', async () => {
    vi.stubGlobal('navigator', { ...navigator, platform: 'MacIntel' });
    const long = '- step\n'.repeat(20_000);
    await render({
      ...planFiles('plan.md'),
      [PREVIEW]: ok({ kind: 'markdown', size: long.length, text: long }),
    });
    await click(row('Denis'));
    const open = byText('.hm-chip button', S.openFile);
    await act(async () => {
      (open as HTMLElement).click();
      await new Promise((r) => setTimeout(r, 0));
      await new Promise((r) => setTimeout(r, 0));
    });
    const reader = document.querySelector<HTMLElement>('[role="dialog"]');
    expect(reader?.querySelector('.al-md')?.getAttribute('aria-busy')).toBe('true');
    await act(async () => {
      reader?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    await settle();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('shows code with line numbers', async () => {
    vi.stubGlobal('navigator', { ...navigator, platform: 'MacIntel' });
    await render(planFiles('main.ts'));
    await click(row('Denis'));
    await click(byText('.hm-chip button', S.openFile));
    expect(
      document.querySelector('[role="dialog"] .al-code-gutter')?.getAttribute('data-lines'),
    ).toBe(String(PLAN.split('\n').length - 1));
  });

  it('offers no Open for a file that is not text or not saved', async () => {
    vi.stubGlobal('navigator', { ...navigator, platform: 'MacIntel' });
    await render(planFiles('tool.exe'));
    await click(row('Denis'));
    expect(byText('.hm-chip button', S.openFile)).toBeUndefined();
    root.render(h('div'));
    await settle();
    await render(planFiles('plan.md', 'not_saved'));
    await click(row('Denis'));
    expect(byText('.hm-chip button', S.openFile)).toBeUndefined();
  });

  it('explains a file that changed since it arrived, and never shows its text', async () => {
    vi.stubGlobal('navigator', { ...navigator, platform: 'MacIntel' });
    await render({
      ...planFiles('plan.md'),
      [PREVIEW]: { status: 409, body: { error: 'changed' } },
    });
    await click(row('Denis'));
    await click(byText('.hm-chip button', S.openFile));
    const reader = document.querySelector<HTMLElement>('[role="dialog"]');
    expect(reader?.textContent).toContain(S.previewChanged);
    expect(reader?.textContent).not.toContain('Build plan');
  });
});

// WIDGET-POLISH-0511: the "new files" count (bell, widget Needs you) is the notification store's
// `files-<ref>` item. Opening, Show in Finder or "Mark as seen" in the conversation marks it read
// through the existing mark route (the widget itself never writes).
describe('New files are marked seen (WIDGET-POLISH-0511)', () => {
  const SAVE = '/api/ui/files/save';
  const NOTES = '/api/ui/notifications';
  const READ = `/api/ui/notifications/files-${DENIS.contactId}/read`;
  const notes = (read: boolean): Answer =>
    ok({
      items: [
        {
          id: `files-${DENIS.contactId}`,
          kind: 'files',
          ref: DENIS.contactId,
          count: 1,
          at: AT + 40,
          read,
        },
      ],
      unread: read ? 0 : 1,
      approvals: 0,
    });
  const marks = (s: { calls: Call[] }): Call[] =>
    s.calls.filter((c) => c.url === READ && c.method === 'POST');

  it('the conversation says new files wait, and Mark as seen marks them read', async () => {
    const s = await render(
      base({ [NOTES]: [notes(false), notes(true)], [READ]: ok({ status: 'done' }) }),
    );
    await click(row('Denis'));
    expect(document.body.textContent).toContain(fmt(S.newFilesFrom, { name: 'Denis' }));
    const button = byText('button', S.markSeen);
    expect(button?.getAttribute('aria-label')).toBe(fmt(S.markFilesSeenLabel, { name: 'Denis' }));
    await click(button);
    expect(marks(s)).toHaveLength(1);
    expect(marks(s)[0]?.headers.get('X-AgentLink-CSRF')).toBe('t');
    expect(document.body.textContent).not.toContain(fmt(S.newFilesFrom, { name: 'Denis' }));
    expect(lintVocabulary(document.body.textContent ?? '')).toEqual([]);
  });

  it('Show in Finder on a received file marks the new files seen', async () => {
    vi.stubGlobal('navigator', { ...navigator, platform: 'MacIntel' });
    const s = await render(
      base({
        [NOTES]: [notes(false), notes(true)],
        [READ]: ok({ status: 'done' }),
        [REVEAL]: ok({ status: 'shown' }),
      }),
    );
    await click(row('Denis'));
    expect(marks(s)).toHaveLength(0);
    await click(byText('button', S.showInFinder));
    expect(marks(s)).toHaveLength(1);
  });

  it('Open on a received text file marks the new files seen', async () => {
    const PLAN_ID = `${ENV_FILE}.00`;
    const PREVIEW = `/api/ui/files/received/preview?id=${encodeURIComponent(PLAN_ID)}`;
    const s = await render(
      base({
        [NOTES]: [notes(false), notes(true)],
        [READ]: ok({ status: 'done' }),
        [RECEIVED]: ok({
          items: [
            {
              id: PLAN_ID,
              from: 'Denis',
              at: AT + 40,
              name: 'plan.md',
              size: 12,
              state: 'saved',
              savedName: 'plan.md',
              proof: false,
            },
          ],
        }),
        [box(DENIS, 'in')]: ok({
          items: [msg(ENV_FILE, 'The plan', AT + 40, { files: [{ name: 'plan.md', size: 12 }] })],
        }),
        [PREVIEW]: ok({ kind: 'markdown', size: 12, text: '# Plan\n' }),
      }),
    );
    await click(row('Denis'));
    expect(marks(s)).toHaveLength(0);
    await click(byText('.hm-chip button', S.openFile));
    expect(document.querySelector('[role="dialog"]')).toBeTruthy();
    expect(marks(s)).toHaveLength(1);
  });

  it('Save to Inbox on a received file marks the new files seen', async () => {
    const s = await render(
      base({
        [NOTES]: [notes(false), notes(true)],
        [READ]: ok({ status: 'done' }),
        [RECEIVED]: ok({
          items: [
            {
              id: `${ENV_FILE}.00`,
              from: 'Denis',
              at: AT + 40,
              name: 'logo-sketch-v1.png',
              size: 1_200_000,
              state: 'not_saved',
              proof: false,
            },
          ],
        }),
        [SAVE]: ok({ status: 'saved' }),
      }),
    );
    await click(row('Denis'));
    expect(marks(s)).toHaveLength(0);
    await click(byText('button', I.saveToInbox));
    const input = q<HTMLInputElement>('.ib-save input');
    expect(input).toBeTruthy();
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      set?.call(input, 'ABCD-EFGH-IJKL-MNOP');
      input?.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await click(byText('button', I.confirmSave));
    expect(s.calls.some((c) => c.url === SAVE && c.method === 'POST')).toBe(true);
    expect(marks(s)).toHaveLength(1);
  });

  it('nothing unseen: no banner, and a file action writes no mark', async () => {
    vi.stubGlobal('navigator', { ...navigator, platform: 'MacIntel' });
    const s = await render(base({ [NOTES]: notes(true), [REVEAL]: ok({ status: 'shown' }) }));
    await click(row('Denis'));
    expect(byText('button', S.markSeen)).toBeUndefined();
    await click(byText('button', S.showInFinder));
    expect(marks(s)).toHaveLength(0);
  });
});
