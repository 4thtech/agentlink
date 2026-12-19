// Fills the invite page (08 §4, 11 §6.5, b11 §33.1). Every value from the payload (the name, the
// expiry, the fingerprint) is set with `textContent` only, never as HTML, so under Trusted Types no
// HTML sink is used at all. The page's elements are fixed in the HTML: nothing here creates an
// element, and nothing derived from the invite becomes one.
//
// U3-invite: the step section sits apart from the inviter section and holds no payload text: only the
// fixed texts, the commands and the canonical link. Each Copy button copies the string the script
// holds, never text read back from the page, with no trailing line break.
// BETA-060-INVITE-PAGE: one clear way per visitor. On a computer "Open in AgentLink" comes first
// (BETA-060-DEEPLINK), then "New to AgentLink?": the app to download for this Mac or Windows
// computer in three steps, or the one command on Linux (and wherever an app is switched off in
// config.ts). Everything else is in one closed section, "Other ways". A phone gets the link to send
// to a computer and nothing to install.
import { MAC_APP_AVAILABLE, MAC_APP_URLS, WIN_APP_AVAILABLE, WIN_APP_URL } from './config.js';
import type { InviteView } from './invite-state.js';
import type { InviteCommands } from './prompt.js';
import { DESKTOP_APP_LINKS } from './flags.js';
import { askFor, invitesHeading, strings } from './strings.js';

/** The computer to install on (WP-2, REL051-INV). */
export type Os = 'mac' | 'windows' | 'linux';

const OSES: readonly Os[] = ['mac', 'windows', 'linux'];

/** The installer command of each computer: Mac and Linux share the shell installer. */
export const COMMAND_FOR: Readonly<Record<Os, keyof InviteCommands>> = {
  mac: 'unix',
  windows: 'windows',
  linux: 'unix',
};

function element(doc: Document, id: string): HTMLElement {
  const found = doc.getElementById(id);
  if (found === null) throw new Error(`missing element ${id}`);
  return found;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Works once, until 19 Oct 2026." for unix seconds (UTC). */
export function formatExpiry(seconds: number): string {
  const at = new Date(seconds * 1000);
  const day = `${String(at.getUTCDate())} ${MONTHS[at.getUTCMonth()] ?? ''} ${String(at.getUTCFullYear())}`;
  return `${strings.inviter.expiryPrefix}${day}${strings.inviter.expirySuffix}`;
}

/** "agentlink.4thtech.io/i#jVPL…mfnHw": the host, the path and the ends of the fragment. */
export function shorten(link: string): string {
  const at = link.indexOf('#');
  const head = link.slice(0, at + 1).replace(/^https:\/\//, '');
  const rest = link.slice(at + 1);
  return rest.length <= 14 ? head + rest : `${head}${rest.slice(0, 4)}…${rest.slice(-5)}`;
}

/**
 * WP-2, REL051-INV: the computer chosen first for a browser's user agent: Windows, Linux (also
 * ChromeOS and Android), otherwise Mac (also iPhone and iPad, and anything unknown). Read in the
 * page only; nothing is sent to choose it.
 */
export function osFor(userAgent: string): Os {
  if (/\bWindows\b/.test(userAgent)) return 'windows';
  if (/\b(iPhone|iPad|iPod|Macintosh|Mac OS X)\b/.test(userAgent)) return 'mac';
  if (/\b(Linux|X11|CrOS|Android)\b/.test(userAgent)) return 'linux';
  return 'mac';
}

/**
 * REL051-INV: true for a phone or tablet, where the command cannot run. iPadOS 13 and later report
 * a Mac user agent, so a Mac user agent with more than one touch point (`navigator.maxTouchPoints`)
 * is a tablet too; a Mac has none.
 */
export const isPhone = (userAgent: string, maxTouchPoints = 0): boolean =>
  /\b(iPhone|iPad|iPod|Android|Mobile)\b/.test(userAgent) ||
  (/\bMacintosh\b/.test(userAgent) && maxTouchPoints > 1);

/**
 * BETA-060-DEEPLINK: true for Safari on a Mac, which shows an "address is invalid" error when no app
 * handles a link. Safari is a Mac browser with the `Version/` and `Safari/` words and no word of
 * another browser; anything else counts as not Safari.
 */
export const isMacSafari = (userAgent: string): boolean =>
  /\bMacintosh\b/.test(userAgent) &&
  /\bVersion\/[\d.]+ .*\bSafari\//.test(userAgent) &&
  !/Chrome|Chromium|CriOS|Edg|Firefox|FxiOS|OPR/.test(userAgent);

/** How long "Copied" stays (b11 §6 row 6). */
const COPIED_MS = 1600;

/** Page options read from the browser (REL051-INV). `macApp` defaults to MAC_APP_AVAILABLE. */
export interface RenderOptions {
  /** The computer shown first (WP-2); null on a phone or tablet, which shows none. */
  readonly os?: Os | null;
  /** A phone or tablet: show how to send the link to a computer, and nothing to install. */
  readonly phone?: boolean;
  /** The Mac app release switch (tests pass it; the page uses the build constant). */
  readonly macApp?: boolean;
  /** WIN-DESK-1d: the Windows app release switch (default WIN_APP_AVAILABLE). */
  readonly winApp?: boolean;
  /** BETA-060-DEEPLINK: the app links switch (default DESKTOP_APP_LINKS, flags.ts). */
  readonly appLinks?: boolean;
}

/**
 * Shows `view`. `copy` writes a string to the clipboard; the page never pastes, and drawing it opens
 * nothing (app-open.ts does, once).
 * `retry` checks the invite once more (the `unreachable` state's Try again button). WP-D9: the app
 * links follow the build-time flag of flags.ts.
 */
export function render(
  doc: Document,
  view: InviteView,
  copy: (text: string) => Promise<void>,
  retry?: () => void,
  options: RenderOptions = {},
): void {
  const {
    phone = false,
    macApp = MAC_APP_AVAILABLE,
    winApp = WIN_APP_AVAILABLE,
    appLinks = DESKTOP_APP_LINKS,
  } = options;
  const state = element(doc, 'state');
  const retryButton = element(doc, 'retry') as HTMLButtonElement;
  const inviter = element(doc, 'inviter');
  const facts = element(doc, 'inviter-facts');
  const tag = element(doc, 'inviter-id');
  const step = element(doc, 'step');
  const wayApp = element(doc, 'way-app');
  const wayPhone = element(doc, 'way-phone');
  const install = element(doc, 'install');
  const installed = element(doc, 'installed');
  const wayDownload = element(doc, 'way-download');
  const wayCommand = element(doc, 'way-command');
  const wayTerminal = element(doc, 'way-terminal');
  const wayNode = element(doc, 'way-node');
  const more = element(doc, 'more') as HTMLDetailsElement;
  const macAppBlock = element(doc, 'mac-app');
  const winAppBlock = element(doc, 'win-app');
  const copyStatus = element(doc, 'copy-status');
  const help = element(doc, 'help');
  const helpPrivacy = element(doc, 'help-privacy');
  const helpUnchecked = element(doc, 'help-unchecked');
  const helpAgain = element(doc, 'help-again');
  const osButtons = OSES.map((o) => [o, element(doc, `os-${o}`) as HTMLButtonElement] as const);
  const openLinks = [
    [element(doc, 'open-app'), strings.step.openApp],
    [element(doc, 'open-installed'), strings.step.openInstalled],
  ] as const;
  const downloads = [
    [element(doc, 'mac-app-arm64'), macApp, MAC_APP_URLS.arm64, strings.step.macApp.arm64],
    [element(doc, 'mac-app-x64'), macApp, MAC_APP_URLS.x64, strings.step.macApp.x64],
    [element(doc, 'win-app-link'), winApp, WIN_APP_URL, strings.step.winApp.link],
  ] as const;
  // Every Copy button with its resting text; the string it copies is set below.
  const copyButtons = (
    [
      ['copy', strings.step.copy],
      ['copy-terminal', strings.step.copy],
      ['copy-node', strings.step.copy],
      ['copy-ai', strings.step.copy],
      ['copy-link', strings.step.copyLink],
      ['copy-phone', strings.step.copyLink],
    ] as const
  ).map(([id, label]) => ({ id, label, button: element(doc, id) as HTMLButtonElement }));
  const previews = ['step-text', 'terminal-text', 'node-text'].map((id) => element(doc, id));

  const setText = (id: string, text: string): void => {
    element(doc, id).textContent = text;
  };
  const showState = (title: string, next: string): void => {
    setText('state-title', title);
    setText('state-next', next);
  };

  // Start from nothing shown: a state never shows a command, a link or a sentence (WP-D9: no app
  // link unless this build has them on and this view is a checked invite).
  for (const part of [inviter, step, wayApp, wayPhone, install, installed, retryButton])
    part.hidden = true;
  for (const part of [wayDownload, wayCommand, macAppBlock, winAppBlock]) part.hidden = true;
  for (const part of [helpPrivacy, helpUnchecked, helpAgain]) part.hidden = true;
  for (const part of [...previews, copyStatus]) part.textContent = '';
  for (const { button } of copyButtons) button.onclick = null;
  for (const [, button] of osButtons) button.onclick = null;
  for (const [link] of [...openLinks, ...downloads]) {
    link.removeAttribute('href');
    link.textContent = '';
  }
  retryButton.onclick = null;
  retryButton.disabled = false;
  more.open = false;

  state.dataset['state'] = view.kind;
  const text = strings.states[view.kind];
  showState(
    text.title,
    view.kind === 'expired' && view.name !== undefined ? askFor(view.name) : text.next,
  );
  state.hidden = view.kind === 'ready';
  // A link that can't be used says one thing and one next step; the help is for the others.
  help.hidden = view.kind !== 'ready' && view.kind !== 'none';

  if (view.kind === 'unreachable' && retry !== undefined) {
    retryButton.textContent = strings.retry;
    retryButton.hidden = false;
    // One click, one more check: the button is off until that check is shown.
    retryButton.onclick = (): void => {
      retryButton.onclick = null;
      retryButton.disabled = true;
      showState(strings.states.loading.title, strings.states.loading.next);
      retry();
    };
  }

  if (view.kind === 'ready') {
    const { inviter: who, commands, inviteUrl } = view;
    // The name is text; "Someone" when the page knows none (the name rule's fallback, or no
    // details: app-open.ts's limit, which also leaves the facts out).
    setText(
      'invite-heading',
      who === undefined || who.fallback ? strings.heading.someone : invitesHeading(who.name),
    );
    setText('inviter-label', strings.inviter.label);
    setText('inviter-tag', who === undefined ? '' : who.fingerprint);
    setText('inviter-tag-label', strings.inviter.tag);
    tag.hidden = who === undefined;
    setText('inviter-expiry', who === undefined ? '' : formatExpiry(who.expiresAt));
    facts.hidden = who === undefined;
    helpUnchecked.hidden = who === undefined;
    inviter.hidden = false;

    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    const resetLabels = (): void => {
      for (const { button, label } of copyButtons) button.textContent = label;
    };
    resetLabels();
    // `textOf` gives the string held by the script; the page's own text is never copied.
    const onCopy = (id: string, textOf: () => string | undefined): void => {
      const found = copyButtons.find((c) => c.id === id);
      if (found === undefined) throw new Error(`no copy button ${id}`);
      const { button, label } = found;
      button.onclick = (): void => {
        const value = textOf();
        if (value === undefined) return;
        copy(value).then(
          () => {
            resetLabels();
            button.textContent = strings.step.copied;
            copyStatus.dataset['state'] = 'copied';
            copyStatus.textContent = strings.step.copied;
            const pending = timers.get(id);
            if (pending !== undefined) clearTimeout(pending);
            timers.set(
              id,
              setTimeout(() => {
                button.textContent = label;
              }, COPIED_MS),
            );
          },
          () => {
            copyStatus.dataset['state'] = 'failed';
            copyStatus.textContent = phone ? strings.step.copyFailedPhone : strings.step.copyFailed;
          },
        );
      };
    };
    // One short text (the link in it is shortened), never the whole link.
    const preview = (id: string, value: string | undefined): void => {
      setText(id, (value ?? '').split(inviteUrl).join(shorten(inviteUrl)));
    };

    if (phone) {
      // AgentLink does not run here: the link to send to a computer, and nothing else.
      setText('phone-heading', strings.step.phone.heading);
      setText('phone-help', strings.step.phone.help);
      setText('phone-note', strings.step.phone.note);
      onCopy('copy-phone', () => inviteUrl);
      wayPhone.hidden = false;
    } else {
      // WP-D9, BETA-060-DEEPLINK: "Open in AgentLink" first, the install choice always under it. The
      // address is the script's own `agentlink://join#<payload>` (built from the checked payload,
      // never read from the page); this computer's handler takes it, so it reaches no server.
      if (appLinks) {
        for (const [link, label] of openLinks) {
          link.setAttribute('href', view.appLink);
          link.textContent = label;
        }
        setText('app-help', strings.step.openAppHelp);
        wayApp.hidden = false;
        installed.hidden = false;
      }
      setText('installed-help', appLinks ? strings.step.installedHelp : strings.step.linkHelp);
      setText('installed-nothing', strings.step.installedNothing);
      element(doc, 'installed-nothing').hidden = !appLinks;

      setText('install-heading', strings.step.installHeading);
      setText('install-help', strings.step.installHelp);
      for (const [link, on, url, label] of downloads) {
        if (!on) continue;
        link.setAttribute('href', url);
        link.textContent = label;
      }
      setText('mac-app-which', strings.step.macApp.which);
      setText('win-app-which', strings.step.winApp.which);
      setText('copy-step', strings.step.copyStep);

      setText('more-title', strings.step.more);
      setText('way-link-title', strings.step.link);
      setText('link-help', strings.step.linkHelp);
      setText('way-node-title', strings.step.node);
      setText('node-help', strings.step.nodeHelp);
      preview('node-text', commands?.node);
      setText('way-ai-title', strings.step.askAi);
      setText('ai-help', strings.step.askAiHelp);
      // Too long for a command (08 §4): the commands are left out, the other ways stay.
      wayNode.hidden = commands === undefined;

      let chosen: Os = options.os ?? 'mac';
      const command = (): string | undefined => commands?.[COMMAND_FOR[chosen]];
      onCopy('copy', command);
      onCopy('copy-terminal', command);
      onCopy('copy-node', () => commands?.node);
      onCopy('copy-ai', () => view.sentence);
      onCopy('copy-link', () => inviteUrl);

      // WP-2: the computer buttons. Mac and Windows show their app, with the command under "Other
      // ways"; Linux, or an app that is switched off, shows the command.
      const choose = (o: Os): void => {
        chosen = o;
        for (const [other, button] of osButtons)
          button.setAttribute('aria-pressed', other === o ? 'true' : 'false');
        const app =
          o === 'mac' && macApp
            ? strings.step.macApp
            : o === 'windows' && winApp
              ? strings.step.winApp
              : undefined;
        wayDownload.hidden = app === undefined;
        macAppBlock.hidden = app !== strings.step.macApp;
        winAppBlock.hidden = app !== strings.step.winApp;
        setText('install-step', app?.install ?? '');
        setText('first-open', app?.firstOpen ?? '');

        wayCommand.hidden = app !== undefined || commands === undefined;
        wayTerminal.hidden = app === undefined || commands === undefined;
        preview('step-text', app === undefined ? command() : undefined);
        setText('open-help', strings.step.openHelp[o]);
        setText('step-help', strings.step.commandHelp[o]);
        preview('terminal-text', app === undefined ? undefined : command());
        setText('way-terminal-title', o === 'linux' ? '' : strings.step.terminal[o]);
        setText('terminal-help', `${strings.step.openHelp[o]} ${strings.step.commandHelp[o]}`);
        // Nothing above it to install with: the other ways are the way.
        if (app === undefined && commands === undefined) more.open = true;
      };
      element(doc, 'os-group').setAttribute('aria-label', strings.step.os.label);
      for (const [o, button] of osButtons) {
        button.textContent = strings.step.os[o];
        button.onclick = (): void => {
          if (chosen === o) return;
          choose(o);
          resetLabels();
          copyStatus.textContent = '';
        };
      }
      choose(chosen);
      install.hidden = false;
    }

    helpPrivacy.hidden = false;
    helpAgain.hidden = phone;
    step.hidden = false;
  }

  state.dataset['ready'] = 'true';
}
