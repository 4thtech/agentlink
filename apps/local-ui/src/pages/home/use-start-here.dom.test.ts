// @vitest-environment jsdom
// The Start here model (UX2-g, U3-j; B-11 §27). The shell runs it once for the empty states (is the
// invite step done?); the card it was drawn by went with the old Home page (BETA-060), these rules stay:
// - steps tick only from reads, never from a timer; what happened once is remembered in this browser;
// - the recovery kit is never remembered; a failed or throwing read keeps the last answer;
// - a step done while you watch is announced; at the end "You're all set." and the model hides.
import { act, createElement as h, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContactRow } from '../contacts/data.js';
import { START_DONE_KEY, type StartHereReads, type StepId } from './start-here.js';
import { inviteStillToDo, type StartHereModel } from './start-here-context.js';
import { useStartHere } from './use-start-here.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
let model: StartHereModel;

beforeEach(() => {
  localStorage.clear();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  delete document.documentElement.dataset['motion'];
});

const CONTACT: ContactRow = {
  ref: `0x${'a'.repeat(40)}`,
  name: 'Marko',
  nameSource: 'owner',
  label: 'self-declared',
  status: 'active',
  pairing: 'complete',
  since: 1_760_000_000,
};

interface Live {
  protect: boolean | undefined;
  contacts: readonly ContactRow[] | undefined;
  sent: boolean | undefined;
  replied: boolean | undefined;
  kitSaved: boolean | undefined;
}
const fresh = (over: Partial<Live> = {}): Live => ({
  protect: true,
  contacts: [],
  sent: undefined,
  replied: false,
  kitSaved: false,
  ...over,
});
/** Reads that answer from a mutable object, so a test can change what is true. */
const reads = (live: Live, extra: Partial<StartHereReads> = {}): StartHereReads => ({
  protect: async () => live.protect,
  agent: async () =>
    live.protect === undefined
      ? undefined
      : { named: true, connected: true, appName: 'Claude Code', running: true },
  contacts: async () => live.contacts,
  sent: async () => live.sent,
  replied: async () => live.replied,
  kitSaved: () => live.kitSaved,
  intervalMs: 1_000,
  allSetMs: 1_600,
  ...extra,
});

function Probe({ r }: { r: StartHereReads }): ReactElement | null {
  model = useStartHere(r);
  return null;
}
async function mount(r: StartHereReads): Promise<void> {
  await act(async () => {
    root.render(h(Probe, { r }));
  });
  await act(async () => {
    await Promise.resolve();
  });
}
async function remount(r: StartHereReads): Promise<void> {
  act(() => root.unmount());
  root = createRoot(host);
  await mount(r);
}
async function tick(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}
const stateOf = (id: StepId): string | undefined =>
  model.view?.steps.find((s) => s.id === id)?.state;
const DONE = fresh({ contacts: [CONTACT], sent: true, replied: true, kitSaved: true });

describe('Start here model: the invite step (the empty states)', () => {
  it('is to do with no contact, done once there is one, and unknown without an answer', async () => {
    vi.useFakeTimers();
    const live = fresh();
    await mount(reads(live));
    expect(inviteStillToDo(model)).toBe(true);
    live.contacts = [CONTACT];
    await tick(1_100);
    expect(inviteStillToDo(model)).toBe(false);
    localStorage.clear();
    await remount(reads(fresh({ contacts: undefined })));
    expect(model.inviteDone).toBeUndefined();
    expect(inviteStillToDo(model)).toBe(false);
  });
});

describe('Start here model: what is remembered', () => {
  it('is hidden when everything counted is done at load, and stays so when a contact is removed', async () => {
    vi.useFakeTimers();
    const live = { ...DONE };
    await mount(reads(live));
    expect(model.phase).toBe('hidden');
    Object.assign(live, { contacts: [], sent: undefined, replied: undefined });
    await tick(2_500);
    expect(model.phase).toBe('hidden');
  });

  it('remembers what happened in this browser, and a failed read keeps it', async () => {
    await mount(reads(fresh({ contacts: [CONTACT], sent: false })));
    expect(JSON.parse(localStorage.getItem(START_DONE_KEY) ?? '[]')).toEqual(
      expect.arrayContaining(['protect', 'invite']),
    );
    await remount(
      reads({
        protect: undefined,
        contacts: undefined,
        sent: undefined,
        replied: undefined,
        kitSaved: undefined,
      }),
    );
    expect(stateOf('protect')).toBe('done');
    expect(stateOf('invite')).toBe('done');
  });

  it('the recovery kit is never remembered: it is derived again on every load', async () => {
    await mount(reads({ ...DONE }));
    expect(JSON.parse(localStorage.getItem(START_DONE_KEY) ?? '[]')).not.toContain('kit');
    await remount(reads({ ...DONE, kitSaved: false }));
    expect(stateOf('kit')).toBe('next');
  });

  it('a timer never ticks a step', async () => {
    vi.useFakeTimers();
    await mount(reads(fresh({ contacts: [CONTACT], sent: false })));
    await tick(60_000);
    expect(stateOf('send')).toBe('next');
  });
});

describe('Start here model: announcements and leaving', () => {
  it('announces a step done while you watch, never one already done at load', async () => {
    vi.useFakeTimers();
    const live = fresh();
    await mount(reads(live));
    expect(model.announce).toBe('');
    live.contacts = [{ ...CONTACT, pairing: 'pending' }];
    await tick(1_100);
    expect(model.announce).toBe('Step done: Invite your first contact. 4 of 7.');
  });

  it('the last step: "You\'re all set." for 1.6 s, then hidden; at once with reduced motion', async () => {
    vi.useFakeTimers();
    const live = { ...DONE, sent: false };
    await mount(reads(live));
    expect(model.phase).toBe('shown');
    live.sent = true;
    await tick(1_100);
    expect(model.phase).toBe('allset');
    expect(model.announce).toBe("You're all set.");
    await tick(2_200);
    expect(model.phase).toBe('hidden');

    localStorage.clear();
    document.documentElement.dataset['motion'] = 'reduced';
    const again = { ...DONE, sent: false };
    await remount(reads(again));
    again.sent = true;
    await tick(1_100);
    expect(model.phase).toBe('hidden');
    expect(model.announce).toBe("You're all set.");
  });
});

describe('Start here model: loading and failed reads', () => {
  it('is loading until the reads answer, but hidden when setup was already complete here', async () => {
    const never = { protect: () => new Promise<boolean>(() => undefined) };
    await mount(reads(fresh(), never));
    expect(model.phase).toBe('loading');
    localStorage.setItem(
      START_DONE_KEY,
      JSON.stringify(['protect', 'name', 'invite', 'send', 'reply']),
    );
    await remount(reads(fresh({ kitSaved: true }), never));
    expect(model.phase).toBe('hidden');
  });

  it('nothing ever known: hidden; a read that throws is a failed read, not a crash', async () => {
    await mount(
      reads({
        protect: undefined,
        contacts: undefined,
        sent: undefined,
        replied: undefined,
        kitSaved: undefined,
      }),
    );
    expect(model.phase).toBe('hidden');
    await remount(reads(fresh(), { contacts: () => Promise.reject(new Error('x')) }));
    expect(model.phase).toBe('shown');
    expect(model.inviteDone).toBeUndefined();
  });
});
