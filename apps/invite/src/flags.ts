// WP-D9, BETA-060-DEEPLINK build-time flag: opening the AgentLink app from the invite page.
//
// `__AGENTLINK_DESKTOP_APP_LINKS__` is a BUILD-TIME constant set by vite.config.ts (`define`), on
// since 0.6.0. Off, the page never tries the app and shows no app link (they stay hidden, with no
// address and no text). In unit tests and an unbundled run the constant is undefined, which also
// means off.
declare const __AGENTLINK_DESKTOP_APP_LINKS__: boolean | undefined;

/** True only in a build made with the desktop app links turned on. */
export const DESKTOP_APP_LINKS: boolean =
  typeof __AGENTLINK_DESKTOP_APP_LINKS__ !== 'undefined' && __AGENTLINK_DESKTOP_APP_LINKS__;
