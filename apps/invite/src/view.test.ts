// REL051-INV, BETA-060-INVITE-PAGE: the computer chosen first (from the user agent only), one main way
// per computer, what a phone gets and the app release switches. Node has no DOM, so `render` runs against a small fake
// document built from the ids of the real page (site/i/index.html); the Chromium tests in
// e2e/test/invite-page-*.test.ts cover the built page itself.
import { describe, expect, it } from 'vitest';
import pageHtml from '../site/i/index.html?raw';
import {
  DOCS_BASE,
  DOCS_LINKS,
  MAC_APP_AVAILABLE,
  MAC_APP_URLS,
  WIN_APP_AVAILABLE,
  WIN_APP_URL,
} from './config.js';
import type { InviteView } from './invite-state.js';
import { buildAppLink, buildAskAi, buildCommands } from './prompt.js';
import { strings } from './strings.js';
import { COMMAND_FOR, isMacSafari, isPhone, osFor, render, type Os } from './view.js';

const UA = {
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  safari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  windows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0',
  linux:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  ubuntuFirefox: 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:131.0) Gecko/20100101 Firefox/131.0',
  chromebook:
    'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  android:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
};

describe('osFor and isPhone (REL051-INV)', () => {
  it('chooses Mac, Windows or Linux from the user agent', () => {
    expect(osFor(UA.mac)).toBe('mac');
    expect(osFor(UA.safari)).toBe('mac');
    expect(osFor(UA.windows)).toBe('windows');
    expect(osFor(UA.linux)).toBe('linux');
    expect(osFor(UA.ubuntuFirefox)).toBe('linux');
    expect(osFor(UA.chromebook)).toBe('linux');
    expect(osFor(UA.iphone)).toBe('mac');
    expect(osFor(UA.android)).toBe('linux');
  });

  it('falls back to Mac for an unknown or empty user agent', () => {
    expect(osFor('')).toBe('mac');
    expect(osFor('curl/8.0')).toBe('mac');
  });

  it('knows a phone or tablet', () => {
    expect(isPhone(UA.iphone)).toBe(true);
    expect(isPhone(UA.android)).toBe(true);
    for (const ua of [UA.mac, UA.windows, UA.linux, UA.chromebook]) expect(isPhone(ua)).toBe(false);
  });

  it('knows an iPad that reports a Mac (iPadOS 13+) by its touch points', () => {
    expect(isPhone(UA.safari, 5)).toBe(true);
    expect(isPhone(UA.mac, 5)).toBe(true);
    // A Mac has no touch points (0), and one is not enough to call it a tablet.
    expect(isPhone(UA.safari, 0)).toBe(false);
    expect(isPhone(UA.safari, 1)).toBe(false);
    expect(isPhone(UA.safari)).toBe(false);
    // Touch points alone never make a Windows or Linux computer a tablet.
    expect(isPhone(UA.windows, 10)).toBe(false);
    expect(isPhone(UA.linux, 10)).toBe(false);
  });

  // BETA-060-DEEPLINK: Safari shows an error for a link no app handles, so the page never tries there.
  it('knows Safari on a Mac, and takes no other browser for it', () => {
    expect(isMacSafari(UA.safari)).toBe(true);
    const mac =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko)';
    for (const ua of [
      UA.mac,
      `${mac} Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0`,
      `${mac} Chrome/130.0.0.0 Safari/537.36 OPR/115.0.0.0`,
      `${mac} HeadlessChrome/130.0.0.0 Safari/537.36`,
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:131.0) Gecko/20100101 Firefox/131.0',
      UA.windows,
      UA.linux,
      UA.ubuntuFirefox,
      UA.iphone,
      UA.android,
      '',
    ])
      expect(isMacSafari(ua), ua).toBe(false);
  });

  it('Mac and Linux copy the shell installer, Windows the PowerShell one', () => {
    expect(COMMAND_FOR).toEqual({ mac: 'unix', linux: 'unix', windows: 'windows' });
  });
});

describe('config (REL051-INV)', () => {
  it('has the Mac app switched on, the early build being released (0.5.2)', () => {
    expect(MAC_APP_AVAILABLE).toBe(true);
  });

  it('links only to 4thTech Docs and the project’s GitHub releases, over https', () => {
    for (const url of Object.values(DOCS_LINKS)) expect(url.startsWith(`${DOCS_BASE}/`)).toBe(true);
    expect(DOCS_BASE).toBe('https://wiki.4thtech.io/products/agentlink');
    expect(DOCS_LINKS.guide).toBe(`${DOCS_BASE}/start-here`);
    for (const url of Object.values(MAC_APP_URLS))
      expect(url).toMatch(/^https:\/\/github\.com\/4thtech\/agentlink\/releases\//);
  });

  it('links both Mac app files by their stable names on the latest release', () => {
    expect(MAC_APP_URLS.arm64).toBe(
      'https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-mac-arm64.dmg',
    );
    expect(MAC_APP_URLS.x64).toBe(
      'https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-mac-x64.dmg',
    );
  });

  it('the page links are exactly the docs links, each in a new tab with no referrer', () => {
    const anchors = [...pageHtml.matchAll(/<a\b([^>]*)>/g)].map((m) => m[1] ?? '');
    const hrefs = anchors.flatMap((a) => [...(/\bhref="([^"]*)"/.exec(a)?.slice(1) ?? [])]);
    expect(hrefs).toEqual([DOCS_LINKS.guide, DOCS_LINKS.windows]);
    // The two app links (WP-D9, BETA-060-DEEPLINK) have no address and no text in the HTML; every
    // other link opens in a new tab with no referrer.
    for (const a of anchors.filter((x) => !/\bid="open-(app|installed)"/.test(x))) {
      expect(a).toMatch(/\btarget="_blank"/);
      expect(a).toMatch(/\brel="noopener noreferrer"/);
    }
    // The Mac app's links have no href in the HTML: only the switch gives them one.
    expect(pageHtml).toMatch(/<a id="mac-app-arm64"(?![^>]*href)[^>]*>/);
    expect(pageHtml).toMatch(/<a id="mac-app-x64"(?![^>]*href)[^>]*>/);
    for (const url of Object.values(MAC_APP_URLS)) expect(pageHtml).not.toContain(url);
  });

  it('the help section says what the strings say', () => {
    const flat = pageHtml.replace(/\s+/g, ' ');
    expect(flat).toContain(strings.help.heading);
    for (const key of ['about', 'privacy', 'unchecked', 'again', 'never'] as const)
      expect(flat).toContain(strings.help[key]);
    expect(flat).toContain(`>${strings.help.guide}</a`);
    expect(flat).toContain(`>${strings.help.windows}</a`);
  });
});

// ---- A small fake DOM: one element per id of the real page. ----

interface FakeElement {
  id: string;
  textContent: string;
  hidden: boolean;
  open: boolean;
  disabled: boolean;
  onclick: (() => void) | null;
  dataset: Record<string, string>;
  attrs: Map<string, string>;
  setAttribute(name: string, value: string): void;
  getAttribute(name: string): string | null;
  removeAttribute(name: string): void;
}

function fakeDocument(): { doc: Document; el: (id: string) => FakeElement } {
  const elements = new Map<string, FakeElement>();
  for (const match of pageHtml.matchAll(/<(\w+)\b([^>]*)\bid="([^"]+)"([^>]*)>/g)) {
    const id = match[3] ?? '';
    const attrs = new Map<string, string>();
    for (const a of `${match[2] ?? ''} ${match[4] ?? ''}`.matchAll(/([\w-]+)="([^"]*)"/g))
      attrs.set(a[1] ?? '', a[2] ?? '');
    elements.set(id, {
      id,
      textContent: '',
      hidden: /\shidden\b/.test(`${match[2] ?? ''} ${match[4] ?? ''}`),
      open: false,
      disabled: false,
      onclick: null,
      dataset: {},
      attrs,
      setAttribute(name, value) {
        this.attrs.set(name, value);
      },
      getAttribute(name) {
        return this.attrs.get(name) ?? null;
      },
      removeAttribute(name) {
        this.attrs.delete(name);
      },
    });
  }
  const doc = { getElementById: (id: string) => elements.get(id) ?? null } as unknown as Document;
  const el = (id: string): FakeElement => {
    const found = elements.get(id);
    if (found === undefined) throw new Error(`no ${id}`);
    return found;
  };
  return { doc, el };
}

const LINK = `https://agentlink.4thtech.io/i#2.${'A'.repeat(43)}`;

const ready = (): InviteView => ({
  kind: 'ready',
  inviteUrl: LINK,
  commands: buildCommands(LINK),
  sentence: buildAskAi(LINK),
  appLink: buildAppLink(LINK),
  inviter: {
    name: 'Marko',
    fallback: false,
    label: 'self-declared',
    fingerprint: '7F3A·19C2',
    expiresAt: 1_900_000_000,
  },
});

const noCopy = (): Promise<void> => Promise.resolve();

describe('render (REL051-INV)', () => {
  it('has a fake element for every id it touches', () => {
    const { doc } = fakeDocument();
    expect(() => {
      render(doc, ready(), noCopy, undefined, { os: 'mac', macApp: true });
    }).not.toThrow();
  });

  const SHORT = 'agentlink.4thtech.io/i#2.AA…AAAAA';
  const shown = (command: string | undefined): string => (command ?? '').split(LINK).join(SHORT);
  const pressed = (el: (id: string) => FakeElement): string[] =>
    ['mac', 'windows', 'linux'].filter(
      (o) => el(`os-${o}`).getAttribute('aria-pressed') === 'true',
    );

  // BETA-060-INVITE-PAGE: the app is the main way on Mac and Windows, the command on Linux.
  it('Mac: both app files, the first-open steps, and the command only under Other ways', () => {
    const { doc, el } = fakeDocument();
    render(doc, ready(), noCopy, undefined, { os: 'mac', macApp: true });
    expect(pressed(el)).toEqual(['mac']);
    expect(el('install-heading').textContent).toBe('New to AgentLink?');
    expect(el('way-download').hidden).toBe(false);
    expect(el('mac-app').hidden).toBe(false);
    expect(el('win-app').hidden).toBe(true);
    expect(el('mac-app-arm64').getAttribute('href')).toBe(MAC_APP_URLS.arm64);
    expect(el('mac-app-arm64').textContent).toBe('Download for Apple chip');
    expect(el('mac-app-x64').getAttribute('href')).toBe(MAC_APP_URLS.x64);
    expect(el('mac-app-x64').textContent).toBe('Download for Intel chip');
    expect(el('mac-app-which').textContent).toBe(strings.step.macApp.which);
    expect(el('install-step').textContent).toBe(strings.step.macApp.install);
    expect(el('first-open').textContent).toBe(strings.step.macApp.firstOpen);
    expect(el('way-command').hidden).toBe(true);
    expect(el('step-text').textContent).toBe('');
    expect(el('more').open).toBe(false);
    expect(el('way-terminal').hidden).toBe(false);
    expect(el('terminal-text').textContent).toBe(shown(buildCommands(LINK)?.unix));
    expect(el('node-text').textContent).toBe(shown(buildCommands(LINK)?.node));
  });

  // WIN-DESK-1d: the unsigned Windows early build, by its stable link.
  it('Windows: the app by its stable link, the SmartScreen steps, the command under Other ways', () => {
    expect(WIN_APP_AVAILABLE).toBe(true);
    expect(WIN_APP_URL).toBe(
      'https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-win-x64-setup.exe',
    );
    expect(pageHtml).toMatch(/<a id="win-app-link"(?![^>]*href)[^>]*>/);
    expect(pageHtml).not.toContain(WIN_APP_URL);
    const { doc, el } = fakeDocument();
    render(doc, ready(), noCopy, undefined, { os: 'windows', winApp: true });
    expect(pressed(el)).toEqual(['windows']);
    expect(el('win-app').hidden).toBe(false);
    expect(el('mac-app').hidden).toBe(true);
    expect(el('win-app-link').getAttribute('href')).toBe(WIN_APP_URL);
    expect(el('install-step').textContent).toContain('More info');
    expect(el('install-step').textContent).toContain('Run anyway');
    expect(el('way-command').hidden).toBe(true);
    expect(el('terminal-text').textContent).toBe(shown(buildCommands(LINK)?.windows));
  });

  it('Linux: the one command in three steps, no app and no second copy of the command', () => {
    const { doc, el } = fakeDocument();
    render(doc, ready(), noCopy, undefined, { os: 'linux' });
    expect(pressed(el)).toEqual(['linux']);
    expect(el('way-download').hidden).toBe(true);
    expect(el('way-command').hidden).toBe(false);
    expect(el('step-text').textContent).toBe(shown(buildCommands(LINK)?.unix));
    expect(el('open-help').textContent).toBe(strings.step.openHelp.linux);
    expect(el('step-help').textContent).toBe(strings.step.commandHelp.linux);
    expect(el('way-terminal').hidden).toBe(true);
    expect(el('way-node').hidden).toBe(false);
  });

  it('an app that is switched off is never mentioned: the command is the main way there', () => {
    for (const os of ['mac', 'windows'] as Os[]) {
      const { doc, el } = fakeDocument();
      render(doc, ready(), noCopy, undefined, { os, macApp: false, winApp: false });
      for (const id of ['way-download', 'mac-app', 'win-app', 'way-terminal'])
        expect(el(id).hidden).toBe(true);
      for (const id of ['mac-app-arm64', 'mac-app-x64', 'win-app-link']) {
        expect(el(id).getAttribute('href')).toBeNull();
        expect(el(id).textContent).toBe('');
      }
      expect(el('way-command').hidden).toBe(false);
      expect(el('open-help').textContent).toBe(strings.step.openHelp[os]);
      expect(el('step-text').textContent).toBe(shown(buildCommands(LINK)?.[COMMAND_FOR[os]]));
    }
  });

  it('the buttons switch the computer, and each Copy copies that computer’s command', async () => {
    const { doc, el } = fakeDocument();
    const copied: string[] = [];
    render(
      doc,
      ready(),
      (t) => {
        copied.push(t);
        return Promise.resolve();
      },
      undefined,
      { os: 'mac' },
    );
    el('copy-terminal').onclick?.();
    el('os-windows').onclick?.();
    expect(pressed(el)).toEqual(['windows']);
    expect(el('win-app').hidden).toBe(false);
    el('copy-terminal').onclick?.();
    el('os-linux').onclick?.();
    expect(el('way-command').hidden).toBe(false);
    el('copy').onclick?.();
    el('copy-node').onclick?.();
    el('copy-ai').onclick?.();
    el('copy-link').onclick?.();
    await Promise.resolve();
    const commands = buildCommands(LINK);
    expect(copied).toEqual([
      commands?.unix,
      commands?.windows,
      commands?.unix,
      commands?.node,
      buildAskAi(LINK),
      LINK,
    ]);
  });

  it('too long for a command: no command anywhere, and the other ways are open where no app is', () => {
    for (const os of ['mac', 'linux'] as Os[]) {
      const { doc, el } = fakeDocument();
      const view: InviteView = { ...ready(), commands: undefined } as InviteView;
      render(doc, view, noCopy, undefined, { os });
      for (const id of ['way-command', 'way-terminal', 'way-node'])
        expect(el(id).hidden).toBe(true);
      for (const id of ['step-text', 'terminal-text', 'node-text'])
        expect(el(id).textContent).toBe('');
      expect(el('more').open).toBe(os === 'linux');
    }
  });

  it('on a phone or tablet: copy the link for a computer, and nothing to install', async () => {
    const { doc, el } = fakeDocument();
    const copied: string[] = [];
    render(
      doc,
      ready(),
      (t) => {
        copied.push(t);
        return Promise.resolve();
      },
      undefined,
      { os: null, phone: true, macApp: true, appLinks: true },
    );
    expect(el('way-phone').hidden).toBe(false);
    expect(el('phone-help').textContent).toBe(strings.step.phone.help);
    expect(el('install').hidden).toBe(true);
    expect(el('way-app').hidden).toBe(true);
    for (const id of ['open-app', 'open-installed', 'mac-app-arm64', 'mac-app-x64', 'win-app-link'])
      expect(el(id).getAttribute('href')).toBeNull();
    for (const id of ['step-text', 'terminal-text', 'node-text'])
      expect(el(id).textContent).toBe('');
    el('copy-phone').onclick?.();
    el('copy').onclick?.();
    await Promise.resolve();
    expect(copied).toEqual([LINK]);
    const computer = fakeDocument();
    render(computer.doc, ready(), noCopy, undefined, { os: 'mac', phone: false });
    expect(computer.el('way-phone').hidden).toBe(true);
    expect(computer.el('install').hidden).toBe(false);
  });

  it('says it when copying fails', async () => {
    const { doc, el } = fakeDocument();
    render(doc, ready(), () => Promise.reject(new Error('no')), undefined, { os: 'mac' });
    el('copy-link').onclick?.();
    await Promise.resolve();
    await Promise.resolve();
    expect(el('copy-status').textContent).toBe(strings.step.copyFailed);
    expect(el('copy-link').textContent).toBe('Copy link');
  });

  // BETA-060-DEEPLINK: the app first, the install choice always next to it.
  describe('open in AgentLink (08 §4)', () => {
    const on = { os: 'mac', appLinks: true } as const;

    it('shows the button and "Open my invite" with exactly the app link, and the install choice', () => {
      for (const os of ['mac', 'windows', 'linux'] as Os[]) {
        const { doc, el } = fakeDocument();
        render(doc, ready(), noCopy, undefined, { os, appLinks: true });
        expect(el('way-app').hidden).toBe(false);
        expect(el('open-app').textContent).toBe('Open in AgentLink');
        expect(el('open-installed').textContent).toBe('Open my invite');
        for (const id of ['open-app', 'open-installed'])
          expect(el(id).getAttribute('href')).toBe(`agentlink://join#2.${'A'.repeat(43)}`);
        expect(el('installed').hidden).toBe(false);
        expect(el('install').hidden).toBe(false);
        expect(el(`os-${os}`).getAttribute('aria-pressed')).toBe('true');
      }
    });

    it('never says the app opened', () => {
      const { doc, el } = fakeDocument();
      render(doc, ready(), noCopy, undefined, on);
      expect(el('app-help').textContent).toBe(strings.step.openAppHelp);
      const texts = [
        strings.step.openAppHelp,
        strings.step.installedHelp,
        strings.step.installHelp,
      ];
      for (const text of [...texts, strings.step.installedNothing])
        expect(text).not.toMatch(/\b(opened|is opening|is open|was found|not installed)\b/i);
      expect(strings.step.openAppHelp).toMatch(/If/);
    });

    it('switch off, or no checked invite: no app link anywhere', () => {
      const { doc, el } = fakeDocument();
      render(doc, ready(), noCopy, undefined, on);
      for (const next of [
        () => {
          render(doc, ready(), noCopy, undefined, { os: 'mac', appLinks: false });
        },
        () => {
          render(doc, { kind: 'unavailable' }, noCopy, undefined, on);
        },
        () => {
          render(doc, { kind: 'expired', name: 'Marko' }, noCopy, undefined, on);
        },
      ]) {
        next();
        for (const id of ['open-app', 'open-installed'])
          expect(el(id).getAttribute('href')).toBeNull();
        expect(el('way-app').hidden).toBe(true);
        expect(el('installed').hidden).toBe(true);
      }
    });

    it('a link that cannot be used says one thing and one next step, with no help under it', () => {
      const { doc, el } = fakeDocument();
      render(doc, ready(), noCopy, undefined, on);
      expect(el('help').hidden).toBe(false);
      render(doc, { kind: 'unavailable' }, noCopy, undefined, on);
      expect(el('state-title').textContent).toBe('This link was already used or has expired.');
      expect(el('state-next').textContent).toBe('Each link connects once. Ask for a new one.');
      expect(el('step').hidden).toBe(true);
      expect(el('help').hidden).toBe(true);
      render(doc, { kind: 'expired', name: 'Marko' }, noCopy, undefined, on);
      expect(el('state-next').textContent).toBe('Ask Marko for a new one.');
      render(doc, { kind: 'expired' }, noCopy, undefined, on);
      expect(el('state-next').textContent).toBe('Ask the person who sent it for a new one.');
    });

    it('without the inviter\u2019s details says "Someone", shows no facts and keeps every way in', () => {
      const { doc, el } = fakeDocument();
      const { kind, inviteUrl, commands, sentence, appLink } = ready() as Extract<
        InviteView,
        { kind: 'ready' }
      >;
      const rest: InviteView = { kind, inviteUrl, commands, sentence, appLink };
      render(doc, ready(), noCopy, undefined, on);
      render(doc, rest, noCopy, undefined, on);
      expect(el('invite-heading').textContent).toBe(strings.heading.someone);
      expect(el('inviter-facts').hidden).toBe(true);
      expect(el('inviter-id').hidden).toBe(true);
      expect(el('inviter-tag').textContent).toBe('');
      expect(el('help-unchecked').hidden).toBe(true);
      expect(el('inviter-expiry').textContent).toBe('');
      expect(el('open-app').getAttribute('href')).toBe(`agentlink://join#2.${'A'.repeat(43)}`);
      expect(el('install').hidden).toBe(false);
    });
  });

  it('shows the inviter\u2019s ID tag as one quiet line, the tag alone in monospace (08 §4)', () => {
    const { doc, el } = fakeDocument();
    render(doc, ready(), noCopy, undefined, { os: 'mac', macApp: true });
    expect(el('inviter-id').hidden).toBe(false);
    expect(el('inviter-tag-label').textContent).toBe('ID tag');
    expect(el('inviter-tag').textContent).toBe('7F3A·19C2');
    expect(el('inviter-tag').getAttribute('class')).toBe('mono');
    expect(el('inviter-tag-label').getAttribute('class')).toBeNull();
  });

  it('a state with no invite shows no step, no app, no command and no help about an invite', () => {
    const { doc, el } = fakeDocument();
    render(doc, ready(), noCopy, undefined, { os: 'mac', macApp: true });
    for (const phone of [false, true]) {
      render(doc, { kind: 'none' }, noCopy, undefined, { os: 'mac', phone, macApp: true });
      for (const id of ['step', 'install', 'way-phone', 'mac-app', 'help-privacy', 'help-again'])
        expect(el(id).hidden, id).toBe(true);
      expect(el('help').hidden).toBe(false);
      expect(el('mac-app-arm64').getAttribute('href')).toBeNull();
      expect(el('mac-app-x64').getAttribute('href')).toBeNull();
      expect(el('terminal-text').textContent).toBe('');
      expect(el('copy-link').onclick).toBeNull();
    }
  });
});
