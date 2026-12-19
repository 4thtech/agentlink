// M1-19 (S1; 11 §5.1) and U3-invite (b11 §33.3): the page copy passes the in-chat vocabulary lint,
// none of the fixed strings is built from the invite, and the two that name the inviter take only
// the name-rule output.
import { describe, expect, it } from 'vitest';
import { askFor, invitesHeading, strings } from './strings.js';
import { BANNED } from './testing/vocabulary.js';

const texts = (value: unknown): string[] =>
  typeof value === 'string'
    ? [value]
    : typeof value === 'function'
      ? []
      : Object.values(value as Record<string, unknown>).flatMap(texts);

/** Words b11 §33.3 keeps out of this page. */
const NEVER = /\b(wallet|key|address|transaction|relay|harness)s?\b/i;

describe('page copy', () => {
  const all = [...texts(strings), invitesHeading('Marko'), askFor('Marko')];

  it('passes the vocabulary lint (11 §5.1) and b11 §33.3', () => {
    // The one line that names passwords says invites never ask for them.
    for (const text of all.filter((t) => t !== strings.help.never)) {
      for (const [name, pattern] of BANNED)
        expect(pattern.test(text), `${name}: ${text}`).toBe(false);
      expect(text).not.toMatch(NEVER);
    }
  });

  it('has no placeholder, so nothing from the invite can be formatted into it', () => {
    for (const text of texts(strings)) expect(text).not.toMatch(/[{}]/);
  });

  it('labels the inviter Not checked yet (11 §5.2)', () => {
    expect(strings.inviter.label).toBe('Not checked yet');
  });

  it('has the b11 §33.3 strings exactly', () => {
    expect(invitesHeading('Marko')).toBe('Marko invites you to connect your AI agents.');
    expect(strings.heading.someone).toBe('Someone invites you to connect your AI agents.');
    expect(strings.step.installHeading).toBe('New to AgentLink?');
    expect(strings.step.more).toBe('Other ways');
    expect(strings.step.askAi).toBe('Ask your AI');
    expect(strings.step.link).toBe('Paste the link yourself');
    // The app's own button (BETA-060-DESIGN).
    expect(strings.step.linkHelp).toContain('“Have an invite link?”');
    expect(strings.step.copyLink).toBe('Copy link');
    // WP-2 (I-1, I-2), REL051-INV: the installer brings Node.js; the Node.js way names the real
    // floor; each computer says where to paste the command.
    expect(strings.step.os).toEqual({
      label: 'Your computer',
      mac: 'Mac',
      windows: 'Windows',
      linux: 'Linux',
    });
    expect(strings.step.commandHelp.mac).toBe(
      'Paste it into Terminal and press Return. It installs AgentLink, and Node.js if needed, then opens the invite.',
    );
    expect(strings.step.commandHelp.windows).toBe(
      'Paste it into PowerShell and press Enter. It installs AgentLink, and Node.js if needed, then opens the invite.',
    );
    expect(strings.step.openHelp.mac).toMatch(/Terminal/);
    expect(strings.step.openHelp.windows).toMatch(/PowerShell/);
    expect(strings.step.nodeHelp).toMatch(/Node\.js 22\.14 or later/);
    // Every computer has a button, a where-to-paste line and a what-it-does line.
    for (const os of ['mac', 'windows', 'linux'] as const) {
      expect(strings.step.os[os]).not.toBe('');
      expect(strings.step.openHelp[os]).not.toBe('');
      expect(strings.step.commandHelp[os]).not.toBe('');
    }
    // BETA-060-DEEPLINK: the app link, before and after installing.
    expect(strings.step.openApp).toBe('Open in AgentLink');
    expect(strings.step.openInstalled).toBe('Open my invite');
    // One message and one next step per state (11 §6.1).
    expect(strings.states.unavailable).toEqual({
      title: 'This link was already used or has expired.',
      next: 'Each link connects once. Ask for a new one.',
    });
    expect(strings.states.expired.title).toBe('This invite has expired.');
    expect(askFor('Marko')).toBe('Ask Marko for a new one.');
    expect(strings.states.damaged).toEqual({
      title: 'This invite is damaged or not supported.',
      next: 'Ask the person who sent it for a new one.',
    });
  });

  // The steps of docs/guide/apps/desktop-app.md "Open it the first time" and "Windows".
  it('says how to open the unsigned apps as the guide does', () => {
    const mac = strings.step.macApp.firstOpen;
    for (const word of ['Done', 'System Settings', 'Privacy & Security', 'Open Anyway'])
      expect(mac).toContain(word);
    expect(mac).not.toMatch(/right-click/i);
    expect(strings.step.winApp.install).toMatch(/More info, then Run anyway/);
  });

  // D-139: a short link's invite is fetched (encrypted) from the drop, so "not sent to any server"
  // or "stays in this page" would be false.
  it('does not claim that nothing is fetched', () => {
    for (const text of all) expect(text).not.toMatch(/any server|stays in this page/i);
    expect(strings.help.privacy).toMatch(/encrypted/);
  });
});
