// The invite page's one first-party script (08 §4, D-53). It reads the fragment in the browser, shows
// what it finds and does nothing else: no beacon, no storage write, no paste. Its one navigation is
// the app link, once (BETA-060-DEEPLINK, app-open.ts); that and the fetch count are the only marks it
// keeps, in this history entry, with nothing from the invite in them. Its one request is for a short link (D-139, 04 §3.6.2): a GET of the invite object by lookupId from the
// drop host, again only when the person clicks Try again. Copying is a user action (the copy button).
import './interpreted-parsers.js'; // first: it must run before the schemas load
import { afterLoad, openVisit, tryAppOnce } from './app-open.js';
import { inviteFetcher } from './drop-fetch.js';
import { DESKTOP_APP_LINKS } from './flags.js';
import { evaluateFragment } from './invite-state.js';
import { isMacSafari, isPhone, osFor, render } from './view.js';

const hash = window.location.hash;
const visit = openVisit(window.history);
const fetchObject = visit.limit(inviteFetcher((input, init) => window.fetch(input, init)));
const copy = (text: string): Promise<void> => navigator.clipboard.writeText(text);
// WP-2, REL051-INV: the computer shown first, and whether this is a phone, from the browser's own
// user agent (nothing leaves the page).
// A phone or tablet (iPadOS reports a Mac, so touch points count too) gets no computer chosen first.
const phone = isPhone(navigator.userAgent, navigator.maxTouchPoints);
const options = { os: phone ? null : osFor(navigator.userAgent), phone };

async function show(): Promise<void> {
  const view = await evaluateFragment(hash, Math.floor(Date.now() / 1000), fetchObject);
  render(
    document,
    view,
    copy,
    () => {
      void show();
    },
    options,
  );
  // After the page is drawn: the button and the install choice are there whatever the browser does.
  afterLoad(window, document, () => {
    tryAppOnce(view, {
      enabled: DESKTOP_APP_LINKS,
      phone,
      safari: isMacSafari(navigator.userAgent),
      visit,
      page: document,
      go: (address) => {
        window.location.assign(address);
      },
    });
  });
}

await show();
