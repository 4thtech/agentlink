// @vitest-environment jsdom
// BETA-060-BUGS (owner report): he pasted an invite link that was already used and "nothing
// happened". The real paste flow on People, with the page's real client over a fake same-origin
// server: every way a link can be unusable ends in a visible, plain message with a next step.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApiClient } from '../../api/client.js';
import { announceContactsChanged } from '../../api/contact-changes.js';
import { CONNECTING_NO_ANSWER_MS } from '../invite/connecting-stage.js';
import { ContactsPage, type ContactsPageProps } from './index.js';
import { createInviteApi } from './invite-api.js';
import { createOwnerClient } from './owner.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LINK = 'https://agentlink.4thtech.io/i#2.AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcdE';
const REF = `0x${'3d'.repeat(20)}`;
const CHECKED = {
  status: 'ok',
  contact: { name: 'Marko', label: 'self-declared', ownerFingerprint: '7F3A·19C2' },
  expiresAt: '2999-01-01T00:00:00Z',
};
const USED_OR_EXPIRED =
  'This link was already used or has expired. Each link connects once. Ask for a new one.';

type Answer = { status: number; body: unknown } | Error;
const answer = (status: number, body: unknown): Answer => ({ status, body });

let host: HTMLElement;
let root: Root;
let connecting: Record<string, unknown>[];
let check: Answer;
let accept: Answer;
let posts: string[];

beforeEach(() => {
  history.replaceState(null, '', '/contacts?paste');
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  connecting = [];
  check = answer(200, CHECKED);
  accept = answer(200, { status: 'pending', contact: CHECKED.contact, sent: true });
  posts = [];
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

async function settle(): Promise<void> {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}

async function mount(over: Partial<ReturnType<typeof createInviteApi>> = {}): Promise<void> {
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    let out: Answer = answer(404, {});
    if (init?.method === 'POST') {
      posts.push(url);
      if (url === '/api/ui/invites/check') out = check;
      if (url === '/api/ui/invites/accept') {
        out = accept;
        if (!(accept instanceof Error) && accept.status === 200) {
          connecting = [
            {
              ref: REF,
              name: 'Marko',
              expiresAt: CHECKED.expiresAt,
              sent: true,
              again: false,
              startedAt: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
            },
          ];
        }
      }
    } else if (url === '/api/ui/contacts') out = answer(200, { status: 'ok', contacts: [] });
    else if (url === '/api/ui/invites') out = answer(200, { invites: [], connecting });
    else if (url === '/api/owner/passkey')
      out = answer(200, {
        passkey: { registered: false, rpId: 'localhost', userId: 'AA', prfSalt: 'AA' },
      });
    if (out instanceof Error) throw out;
    return new Response(JSON.stringify(out.body), {
      status: out.status,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  const o = { fetch: fetchFn, token: 't' };
  await act(async () => {
    root.render(
      createElement<ContactsPageProps>(ContactsPage, {
        api: createApiClient(o),
        owner: createOwnerClient(o),
        invites: { ...createInviteApi(o), ...over },
        pollMs: 60_000,
      }),
    );
  });
  await settle();
}

const text = (): string => host.textContent ?? '';
async function click(label: string): Promise<void> {
  const b = [...host.querySelectorAll('button')].find((x) => x.textContent?.trim() === label);
  if (b === undefined) throw new Error(`no "${label}" in ${text()}`);
  await act(async () => b.click());
  await settle();
}
async function type(el: HTMLTextAreaElement | HTMLInputElement, value: string): Promise<void> {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto.prototype, 'value')?.set?.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
async function paste(): Promise<void> {
  await type(host.querySelector<HTMLTextAreaElement>('textarea[name="invite-link"]')!, LINK);
  await click('Continue');
}
async function acceptWithCode(): Promise<void> {
  await click('Accept with your master code');
  await type(host.querySelector<HTMLInputElement>('input[name="owner-code"]')!, 'ABCD-EFGH');
  const form = host.querySelector<HTMLInputElement>('input[name="owner-code"]')!.form!;
  await act(async () => form.requestSubmit());
  await settle();
}
const alerts = (): string =>
  [...host.querySelectorAll('[role="alert"]')].map((a) => a.textContent ?? '').join(' ');

describe('a pasted link that cannot be used says so', () => {
  it('used or cancelled (the service no longer has it)', async () => {
    check = answer(400, { error: 'unavailable_invite' });
    await mount();
    await paste();
    expect(alerts()).toContain(USED_OR_EXPIRED);
    // Said once: the sentence already has the next step.
    expect(text()).not.toContain('Ask the person who sent it for a new invite.');
    await click('Paste another link');
    expect(host.querySelector('textarea[name="invite-link"]')).not.toBeNull();
  });

  it('expired (the link itself says so)', async () => {
    check = answer(400, { error: 'expired' });
    await mount();
    await paste();
    expect(alerts()).toContain('This invite has expired.');
    expect(text()).toContain('Ask the person who sent it for a new invite.');
  });

  it('your own link, with what to do with it', async () => {
    check = answer(400, { error: 'own_invite' });
    await mount();
    await paste();
    expect(alerts()).toContain('This is your own invite.');
    expect(text()).toContain(
      'Send it to the person you want to connect, or paste it into AgentLink on your other computer.',
    );
    expect(text()).not.toContain('Ask the person who sent it for a new invite.');
  });

  it('already connected to this person: says so before anything is sent', async () => {
    check = answer(200, { ...CHECKED, alreadyContact: { ref: REF, name: 'Marko' } });
    await mount();
    await paste();
    expect(text()).toContain("You're already connected to Marko. Connect again?");
    expect(posts).not.toContain('/api/ui/invites/accept');
  });

  it('no internet: the link could not be checked, try again; the text stays', async () => {
    check = answer(503, { error: 'try_again' });
    await mount();
    await paste();
    expect(alerts()).toContain(
      "AgentLink couldn't check the invite just now. Check your internet connection, then choose Continue again.",
    );
    expect(host.querySelector<HTMLTextAreaElement>('textarea')?.value).toBe(LINK);
  });

  it('AgentLink on this computer does not answer', async () => {
    check = new TypeError('offline');
    await mount();
    await paste();
    expect(alerts()).toContain("Can't reach AgentLink on this computer.");
  });

  it('this ID is paused: says that, not that AgentLink cannot be reached', async () => {
    check = answer(409, { error: 'agent_paused' });
    await mount();
    await paste();
    expect(alerts()).toContain('This ID is paused. Resume it, then choose Continue again.');
    expect(alerts()).not.toContain("Can't reach AgentLink");
  });

  it('a check that breaks never leaves "Checking the invite…" on screen for good', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      await mount({ check: () => Promise.reject(new Error('broken')) });
      await paste();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
    expect(text()).not.toContain('Checking the invite…');
    expect(alerts()).toContain("AgentLink couldn't check the invite just now.");
    expect(unhandled).not.toHaveBeenCalled();
  });

  it('used between the check and Accept', async () => {
    accept = answer(400, { error: 'unavailable_invite' });
    await mount();
    await paste();
    await acceptWithCode();
    expect(alerts()).toContain(USED_OR_EXPIRED);
  });
});

// The owner's case: a used long link holds everything itself, so the check passes, the accept starts
// and the inviter's app never answers (04 §3.6 has no refusal message). The page used to go back to
// the list under "Connecting to Marko…" for good.
describe('a used link this computer cannot tell apart from an inviter who is away', () => {
  it('stops saying "Connecting", says why it may not work and what to do', async () => {
    await mount();
    await paste();
    await acceptWithCode();
    const status = (): string =>
      [...host.querySelectorAll('[role="status"], [role="alert"]')]
        .map((e) => e.textContent ?? '')
        .join(' ');
    expect(text()).toContain('Connecting to Marko…');
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + CONNECTING_NO_ANSWER_MS + 1_000);
    await act(async () => {
      announceContactsChanged();
    });
    await settle();
    expect(status()).not.toContain('Connecting to Marko…');
    expect(status()).toContain(
      "No answer from Marko yet. If this invite was already used or cancelled, it won't connect. Ask Marko for a new one.",
    );
  });

  it('says so when the waiting invite runs out, instead of just disappearing', async () => {
    await mount();
    await paste();
    await acceptWithCode();
    connecting = [{ ...connecting[0], expiresAt: '2001-01-01T00:00:00Z' }];
    await act(async () => announceContactsChanged());
    await settle();
    connecting = [];
    await act(async () => announceContactsChanged());
    await settle();
    expect(text()).toContain(
      "The invite from Marko ran out and didn't connect. Ask Marko for a new one.",
    );
  });
});
