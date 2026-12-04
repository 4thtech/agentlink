// M1-11s-b: the local UI route registry (08 §1; 04 §2.5; I-4).
//
// - Every route declares its method, its path under /api/ui/ and `presence`. A mutating method
//   (POST, PUT, PATCH, DELETE) must declare `presence: true`: registration throws otherwise, so no
//   page card can add an owner operation that skips the central presence gate. A GET route never
//   carries presence (it has no body to carry the proof in).
// - Paths are fixed segments and `:name` parameters only; duplicates and paths outside /api/ui/ throw.
// - The default registry holds the page stubs, each answering 501 `not_implemented`.
import { describe, expect, it } from 'vitest';
import type { LocalUiContext } from './context.js';
import type { LocalUiRoute } from './route-types.js';
import {
  AGENTS_REMOVE_PATH,
  AGENTS_SWITCH_PATH,
  INVITE_ACCEPT_PATH,
  INVITE_CHECK_PATH,
  INVITE_CREATE_PATH,
  LOCAL_UI_API_PREFIX,
  LocalUiRouteRegistry,
  REVEAL_PATH,
  createLocalUiRoutes,
} from './routes.js';

const ok = () => Promise.resolve({ status: 200, body: { ok: true } });
const context = {} as LocalUiContext;

describe('route registration (M1-11s-b, I-4)', () => {
  it('refuses a mutating route that does not declare presence', () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const registry = new LocalUiRouteRegistry();
      const route = { method, path: '/api/ui/rules/set', presence: false, handler: ok };
      expect(() => registry.register(route as never), method).toThrow(/presence/);
      expect(registry.routes()).toHaveLength(0);
    }
  });

  it('refuses a GET route that declares presence, and an unknown method', () => {
    const registry = new LocalUiRouteRegistry();
    expect(() =>
      registry.register({ method: 'GET', path: '/api/ui/x', presence: true, handler: ok } as never),
    ).toThrow(/presence/);
    expect(() =>
      registry.register({
        method: 'HEAD',
        path: '/api/ui/x',
        presence: false,
        handler: ok,
      } as never),
    ).toThrow(/method/);
    expect(() =>
      registry.register({ method: 'POST', path: '/api/ui/x', handler: ok } as never),
    ).toThrow(/presence/);
  });

  it('accepts a mutating route with presence and a GET route without it', () => {
    const registry = new LocalUiRouteRegistry();
    registry.register({ method: 'POST', path: '/api/ui/rules/set', presence: true, handler: ok });
    registry.register({ method: 'GET', path: '/api/ui/rules', presence: false, handler: ok });
    expect(registry.routes().map((r) => `${r.method} ${r.path}`)).toEqual([
      'POST /api/ui/rules/set',
      'GET /api/ui/rules',
    ]);
  });

  it('refuses paths outside /api/ui/, malformed segments and duplicates', () => {
    const registry = new LocalUiRouteRegistry();
    expect(LOCAL_UI_API_PREFIX).toBe('/api/ui/');
    for (const path of [
      '/api/approvals',
      '/api/ui',
      '/api/ui/',
      '/api/ui//x',
      '/api/ui/x/',
      '/api/ui/../approvals',
      '/api/ui/a b',
      '/api/ui/%2e',
      '/api/ui/:',
      '/api/ui/:a/:a',
      'api/ui/x',
    ]) {
      expect(
        () => registry.register({ method: 'GET', path, presence: false, handler: ok }),
        path,
      ).toThrow();
    }
    registry.register({
      method: 'GET',
      path: '/api/ui/contacts/:id',
      presence: false,
      handler: ok,
    });
    expect(() =>
      registry.register({
        method: 'GET',
        path: '/api/ui/contacts/:id',
        presence: false,
        handler: ok,
      }),
    ).toThrow(/already/);
  });

  it('matches fixed segments and strict parameters, and tells a wrong method apart', () => {
    const registry = new LocalUiRouteRegistry();
    registry.register({
      method: 'GET',
      path: '/api/ui/contacts/:id',
      presence: false,
      handler: ok,
    });
    registry.register({
      method: 'DELETE',
      path: '/api/ui/contacts/:id',
      presence: true,
      handler: ok,
    });
    const hit = registry.match('GET', '/api/ui/contacts/c_123-AB');
    expect(hit !== undefined && hit !== 'method' ? hit.params : undefined).toEqual({
      id: 'c_123-AB',
    });
    const del = registry.match('DELETE', '/api/ui/contacts/c1');
    expect(del !== undefined && del !== 'method' ? del.route.presence : undefined).toBe(true);
    expect(registry.match('POST', '/api/ui/contacts/c1')).toBe('method');
    for (const path of [
      '/api/ui/contacts',
      '/api/ui/contacts/',
      '/api/ui/contacts/a/b',
      '/api/ui/contacts/%2e%2e',
      '/api/ui/contacts/a.b',
      `/api/ui/contacts/${'a'.repeat(129)}`,
      '/api/ui/other/c1',
      '/api/approvals',
    ]) {
      expect(registry.match('GET', path), path).toBeUndefined();
    }
  });
});

describe('the default registry: one stub per page (M1-11s-b)', () => {
  it('registers every page stub as a read route that answers 501 not_implemented', async () => {
    // A built page's own test covers its routes (files: api/files.test.ts, M1-11c-a3; contacts: api/contacts.test.ts, M1-11c-a2; proofs:
    // api/proofs.test.ts, M1-11c-a4; top-up and withdraw: api/proofs-top-up.test.ts, M1-11c-a4c).
    const built = new Set([
      // DESK051-UPD: Settings > Updates in the desktop app (api/app-update.test.ts).
      '/api/ui/app-update',
      '/api/ui/app-update/check',
      '/api/ui/rules',
      '/api/ui/rules/review',
      '/api/ui/files',
      '/api/ui/files/review',
      '/api/ui/files/folders',
      // FILES-FOLDER-PICKER: the Inbox folder (api/files-inbox.test.ts).
      '/api/ui/files/inbox/review',
      '/api/ui/files/inbox',
      // MSG-FILES-IO-d: Files, Received and Sent (api/files-io.test.ts).
      '/api/ui/files/received',
      // W4-AUTO-SAVE: the one-time notice's dismiss (api/files-io-auto-save.test.ts).
      '/api/ui/files/auto-save-notice/dismiss',
      '/api/ui/files/sent',
      '/api/ui/contacts',
      '/api/ui/contacts/:ref/safety-code',
      '/api/ui/contacts/:ref/rename-check',
      '/api/ui/contacts/:ref/check',
      '/api/ui/contacts/:ref/rename',
      '/api/ui/contacts/:ref/remove',
      '/api/ui/proofs',
      '/api/ui/proofs/credits',
      '/api/ui/proofs/top-up',
      '/api/ui/proofs/withdraw',
      // MSG-FILES-IO-c: the Messages reads (api/messages.test.ts).
      '/api/ui/messages',
      '/api/ui/messages/:contactId',
      // UX2-f1: the activity pulse (api/messages-pulse.test.ts).
      '/api/ui/messages/pulse',
      // M1-11s-a-d: the status bar's health read (api/health.test.ts).
      '/api/ui/health',
      // MSG-FILES-IO-h: Show in Finder (api/files-io-reveal.test.ts).
      '/api/ui/files/received/reveal',
      // REL051-A34: the in-app preview of a received text file (api/files-preview.test.ts).
      '/api/ui/files/received/preview',
      // W4-FILES-SAVE: Save to Inbox (api/files-save.test.ts).
      '/api/ui/files/save',
      // UX2-d1: create, check and accept an invite (api/invites.test.ts).
      '/api/ui/invites',
      '/api/ui/invites/check',
      '/api/ui/invites/accept',
      // U3-c: the Agents list, the switch kind and the U3 stubs (local-ui/app-host-server.test.ts).
      '/api/ui/agents',
      '/api/ui/agents/switch',
      '/api/ui/agents/label',
      // U3-d: the label pre-check (api/agents-manage.test.ts).
      '/api/ui/agents/label-check',
      '/api/ui/agents/remove',
      '/api/ui/apps',
      '/api/ui/apps/preview',
      '/api/ui/apps/apply',
      '/api/ui/apps/disconnect',
      '/api/ui/flow',
      // U3-invite: the join screen and the handoff kind (local-ui/join-server.test.ts).
      '/api/ui/join',
      '/api/ui/join/accept',
      '/api/ui/join/dismiss',
      '/api/ui/join/handoff',
      // W4-RENAME-REACHES-CONTACTS: "Contacts still see" and the former-name seen mark.
      '/api/ui/agents/card-name',
      // RELAY-CARD-MIGRATION: "Update your contact details" (api/contact-details.test.ts).
      '/api/ui/contact-details',
      '/api/ui/contacts/:ref/name-seen',
      // W4-INVITES-LIST: the open invites (a read) and Cancel (api/invites-short.test.ts).
      '/api/ui/invites',
      '/api/ui/invites/cancel',
      // REL051-B1 (N2): cancel a waiting accept (api/invites-feedback.test.ts).
      '/api/ui/invites/connecting/cancel',
      // REL051-B2: copy an open invite's link again (api/invites-short.test.ts, invites-server.test.ts).
      '/api/ui/invites/link',
      // W4-LIVE-STATUS: the live event stream (local-ui/events-server.test.ts).
      '/api/ui/events',
      // W4-PAUSE: Pause (its own kind) and Resume (local-ui/agents-pause-server.test.ts).
      '/api/ui/agents/pause',
      '/api/ui/agents/resume',
      // W4-SHELL-V2: the app's UI settings (local-ui/ui-settings-server.test.ts).
      '/api/ui/ui-settings',
      // N4: the notification centre (local-ui/notifications-server.test.ts).
      '/api/ui/notifications',
      '/api/ui/notifications/:id/read',
      '/api/ui/notifications/read-all',
      '/api/ui/notifications/refresh',
      // UX1112 WP-12 (F-2): Block and Unblock a contact (local-ui/api/contacts.test.ts).
      '/api/ui/contacts/:ref/block',
      '/api/ui/contacts/:ref/unblock',
      // SEC-INVITE-CAPS: Keep a contact the AI connected (local-ui/api/contacts.test.ts).
      '/api/ui/contacts/:ref/keep',
      // WP-11: the Backup page's read and the recovery-kit export (backup-export-server.test.ts).
      '/api/ui/backup',
      '/api/ui/backup/export',
      // WP-P2: People across all IDs (local-ui/api/people-all.test.ts).
      '/api/ui/people',
      // REL051-RET1: Settings > Storage, sizes only (local-ui/api/storage.test.ts).
      '/api/ui/storage',
      // UX1113 WP-S2: Touch ID & master code (local-ui/owner-presence-server.test.ts).
      '/api/ui/owner-code/check',
      '/api/ui/owner-presence/test',
      '/api/ui/owner-code/replace',
      '/api/ui/owner-code/replace/finish',
      '/api/ui/owner-code/replace/cancel',
      // WP-R2b: Show in Finder for the recovery kit (local-ui/backup-host-server.test.ts).
      '/api/ui/backup/reveal',
      // ATT-SENDFOLDER-FIX: Home's Send folder banner (api/files.test.ts).
      '/api/ui/files/send-folder',
      // RET-4: Delete history and Show in Finder for the Inbox (local-ui/history-server.test.ts).
      '/api/ui/history/delete/begin',
      '/api/ui/history/delete/finish',
      '/api/ui/history/delete/undo',
      '/api/ui/history/delete/status',
      '/api/ui/storage/inbox/reveal',
      // FILES-REVEAL: Show in Finder for the Send folder (local-ui/send-reveal-server.test.ts).
      '/api/ui/files/send-folder/reveal',
      // RET-6: Keep automatically, a read and the save (local-ui/api/retention.test.ts).
      '/api/ui/storage/retention',
      // ATT-APP-ATTACH: attach files in a conversation (local-ui/attach-server.test.ts).
      '/api/ui/attach',
      // UPD-5: Update now and Restart now (api/app-update.test.ts).
      '/api/ui/app-update/install',
      '/api/ui/app-update/restart',
      // TRAY-WIDGET-API (D-155): the menu bar widget's read (api/widget.test.ts).
      '/api/ui/widget',
      // NET-ROUTE: the Message network view read (api/network.test.ts).
      '/api/ui/network',
      // NET-PRECHECK: the server Test (api/network-test.test.ts, network-test-server.test.ts).
      '/api/ui/network/test',
      // NET-OWNER-SET: your own servers, the reset and the progress (api/network-servers.test.ts).
      '/api/ui/network/servers',
      '/api/ui/network/reset',
      '/api/ui/network/progress',
      // NET-ANNOUNCE-OPTOUT: the opt-out on its own (api/network-announce.test.ts).
      '/api/ui/network/announce',
      // AGREE-NODE (D-160): Ask to confirm (api/terms.test.ts, terms-server.test.ts).
      '/api/ui/terms/ask',
      '/api/ui/terms/change',
      '/api/ui/terms/review',
      '/api/ui/terms/send',
      '/api/ui/terms/decline',
      '/api/ui/terms/withdraw',
      '/api/ui/terms/cancel',
      '/api/ui/terms/unsent',
      '/api/ui/terms/confirm',
      // PROOF-LIST-DETAIL: Check proof and Save proof file (api/proofs-detail.test.ts).
      '/api/ui/proofs/:id/verify',
      '/api/ui/proofs/:id/export',
      // PROOF-ADD-OWN-a: Add proof and Get free test credits (api/proofs-add*.test.ts,
      // api/proofs-free-credits.test.ts, proofs-add-server.test.ts).
      '/api/ui/proofs/add',
      '/api/ui/proofs/add/send',
      '/api/ui/proofs/add/cancel',
      '/api/ui/proofs/free-credits',
    ]);
    const registry = createLocalUiRoutes();
    // M1-11b-1: the first-run page has its real status route (api/first-run.test.ts).
    const pages = ['activity'];
    // M1-11s-c: the first-run page's two owner setup routes are covered in owner-setup-route.test.ts.
    const stubs = registry.routes().filter(
      // M1-PAY-CONFIRM-a: the two paid-action confirmation routes are covered in pay-confirm.test.ts.
      (r) =>
        r.presence !== 'setup' &&
        r.presence !== 'pay-confirm' &&
        // W4-ONE-TOUCH: New agent's two routes are covered in create-connect-server.test.ts.
        r.presence !== 'create-agent' &&
        // UX1113-R1: the nine restore routes are covered in restore-server.test.ts.
        r.presence !== 'restore' &&
        // APP-CONTINUITY: the host takeover and show (handoff kind) are covered in join-server.test.ts.
        r.presence !== 'handoff' &&
        // OWNER-START-OVER: the three start-over routes are covered in start-over-server.test.ts.
        r.presence !== 'start-over' &&
        r.path !== '/api/ui/first-run' &&
        !built.has(r.path),
    );
    expect(stubs.map((r) => r.path).sort()).toEqual(pages.map((p) => `/api/ui/${p}`).sort());
    for (const route of stubs as readonly LocalUiRoute[]) {
      expect(route.method).toBe('GET');
      expect(route.presence).toBe(false);
      if (route.presence) throw new Error('unreachable');
      // M1-11c-a1 filled the activity page (api/activity.test.ts).
      if (route.path === '/api/ui/activity') continue;
      const result = await route.handler(context, { params: {}, query: new URLSearchParams() });
      expect(result).toEqual({ status: 501, body: { error: 'not_implemented' } });
    }
  });
});

describe('pay-confirm routes (M1-PAY-CONFIRM-a, 04 §2.5.3)', () => {
  const route = (over: Record<string, unknown>) =>
    ({
      method: 'POST',
      path: '/api/ui/pay-confirm/begin',
      presence: 'pay-confirm',
      step: 'begin',
      ...over,
    }) as unknown as LocalUiRoute;

  it('registers begin and finish, run by the server gate (no handler)', () => {
    const steps = createLocalUiRoutes()
      .routes()
      .filter((r) => r.presence === 'pay-confirm')
      .map((r) => `${r.method} ${r.path}`);
    expect(steps).toEqual(['POST /api/ui/pay-confirm/begin', 'POST /api/ui/pay-confirm/finish']);
  });

  it('refuses a handler, another method, another prefix or a repeated step', () => {
    const registry = new LocalUiRouteRegistry();
    expect(() => registry.register(route({ handler: () => undefined }))).toThrow();
    expect(() => registry.register(route({ method: 'GET' }))).toThrow();
    expect(() => registry.register(route({ path: '/api/ui/rules/pay' }))).toThrow();
    expect(() => registry.register(route({ step: 'other' }))).toThrow();
    registry.register(route({}));
    expect(() => registry.register(route({ path: '/api/ui/pay-confirm/again' }))).toThrow();
  });
});

// MSG-FILES-IO-h (D-134): the one route kind with no presence that is not a read. It is a POST for a
// single fixed local OS action (Show in Finder), signs nothing and writes nothing; only that one
// path may use it, once. Every other mutating route still needs presence.
describe('the reveal route kind (MSG-FILES-IO-h, D-134, I-4)', () => {
  const reveal = () => Promise.resolve({ status: 200, body: { status: 'shown' } });

  it('the default registry has exactly one reveal route, a POST at the fixed path', () => {
    const kinds = createLocalUiRoutes()
      .routes()
      .filter((r) => r.presence === 'reveal');
    expect(kinds.map((r) => `${r.method} ${r.path}`)).toEqual([`POST ${REVEAL_PATH}`]);
    expect(REVEAL_PATH).toBe('/api/ui/files/received/reveal');
  });

  it('no other path, method or second route can use the kind', () => {
    for (const path of [
      '/api/ui/files/received/open',
      '/api/ui/files/reveal',
      '/api/ui/rules/set',
      '/api/ui/files/received/reveal/x',
    ]) {
      const registry = new LocalUiRouteRegistry();
      expect(
        () =>
          registry.register({ method: 'POST', path, presence: 'reveal', handler: reveal } as never),
        path,
      ).toThrow(/reveal/);
      expect(registry.routes()).toHaveLength(0);
    }
    for (const method of ['GET', 'PUT', 'PATCH', 'DELETE']) {
      const registry = new LocalUiRouteRegistry();
      expect(
        () =>
          registry.register({
            method,
            path: REVEAL_PATH,
            presence: 'reveal',
            handler: reveal,
          } as never),
        method,
      ).toThrow(/reveal/);
    }
    const registry = new LocalUiRouteRegistry();
    expect(() =>
      registry.register({ method: 'POST', path: REVEAL_PATH, presence: 'reveal' } as never),
    ).toThrow(/handler/);
    registry.register({
      method: 'POST',
      path: REVEAL_PATH,
      presence: 'reveal',
      handler: reveal,
    } as never);
    expect(() =>
      registry.register({
        method: 'POST',
        path: REVEAL_PATH,
        presence: 'reveal',
        handler: reveal,
      } as never),
    ).toThrow();
    expect(registry.routes()).toHaveLength(1);
  });

  it('still refuses a POST without presence at the reveal path and anywhere else', () => {
    for (const path of [REVEAL_PATH, '/api/ui/files/received/open']) {
      const registry = new LocalUiRouteRegistry();
      expect(() =>
        registry.register({ method: 'POST', path, presence: false, handler: reveal } as never),
      ).toThrow(/presence/);
    }
  });
});

// UX2-d1 (owner decision 1.1): creating and checking an invite need no owner presence, as their own
// named route kind `invite`: only POST, only at the two fixed paths, one route per step. Accepting is
// an ordinary owner route (`presence: true`). Every other mutating route still needs presence.
describe('the invite route kind (UX2-d1, decision 1.1, I-4)', () => {
  const answer = () => Promise.resolve({ status: 200, body: { status: 'ok' } });
  const route = (over: Record<string, unknown>) =>
    ({
      method: 'POST',
      path: INVITE_CHECK_PATH,
      presence: 'invite',
      step: 'check',
      handler: answer,
      ...over,
    }) as unknown as LocalUiRoute;

  it('the default registry has check as the invite kind; create and accept are behind presence', () => {
    const routes = createLocalUiRoutes().routes();
    expect(
      routes.filter((r) => r.presence === 'invite').map((r) => `${r.method} ${r.path}`),
      // U3-invite: "Not now" on the join screen is the invite kind too (no presence, signs nothing).
    ).toEqual([
      `POST ${INVITE_CHECK_PATH}`,
      // W4-INVITES-LIST: Cancel an open invite (no presence, signs nothing).
      'POST /api/ui/invites/cancel',
      // REL051-B1 (N2): Cancel a waiting accept (no presence, signs nothing).
      'POST /api/ui/invites/connecting/cancel',
      // REL051-B2: the kept link of an open invite (no presence, signs nothing, never logged).
      'POST /api/ui/invites/link',
      'POST /api/ui/join/dismiss',
    ]);
    expect(routes.find((r) => r.path === INVITE_ACCEPT_PATH)).toMatchObject({
      method: 'POST',
      presence: true,
    });
    // SEC-INVITE-CAPS (owner decision 18 Nov 2026): Create invite asks for the owner's presence.
    expect(routes.find((r) => r.path === INVITE_CREATE_PATH && r.method === 'POST')).toMatchObject({
      presence: true,
    });
    expect([INVITE_CREATE_PATH, INVITE_CHECK_PATH, INVITE_ACCEPT_PATH]).toEqual([
      '/api/ui/invites',
      '/api/ui/invites/check',
      '/api/ui/invites/accept',
    ]);
  });

  it('no other path, method, step or second route can use the kind', () => {
    for (const path of [
      INVITE_ACCEPT_PATH,
      '/api/ui/invites/new',
      '/api/ui/contacts/invite',
      '/api/ui/rules/set',
      `${INVITE_CREATE_PATH}/x`,
      // SEC-INVITE-CAPS: create is no longer the invite kind.
      INVITE_CREATE_PATH,
    ]) {
      const registry = new LocalUiRouteRegistry();
      expect(() => registry.register(route({ path })), path).toThrow(/invite/);
      expect(registry.routes()).toHaveLength(0);
    }
    for (const method of ['GET', 'PUT', 'PATCH', 'DELETE']) {
      const registry = new LocalUiRouteRegistry();
      expect(() => registry.register(route({ method })), method).toThrow(/invite/);
    }
    const mismatched = new LocalUiRouteRegistry();
    expect(() => mismatched.register(route({ step: 'create' }))).toThrow(/invite/);
    expect(() => mismatched.register(route({ step: 'accept' }))).toThrow(/invite/);
    expect(() => mismatched.register(route({ path: INVITE_CREATE_PATH, step: 'create' }))).toThrow(
      /invite/,
    );
    expect(() => mismatched.register(route({ handler: undefined }))).toThrow(/handler/);
    const registry = new LocalUiRouteRegistry();
    registry.register(route({}));
    registry.register(route({ path: '/api/ui/invites/cancel', step: 'cancel' }));
    expect(() => registry.register(route({}))).toThrow();
    expect(() =>
      registry.register(route({ path: '/api/ui/invites/cancel', step: 'cancel' })),
    ).toThrow();
    expect(registry.routes()).toHaveLength(2);
  });

  it('accept cannot drop presence, and a POST without presence is still refused anywhere', () => {
    for (const path of [INVITE_ACCEPT_PATH, INVITE_CREATE_PATH, '/api/ui/invites/other']) {
      const registry = new LocalUiRouteRegistry();
      expect(() =>
        registry.register({ method: 'POST', path, presence: false, handler: answer } as never),
      ).toThrow(/presence/);
    }
  });
});

// U3-c (D-138, 08 §1): switching the open agent is the sixth named route kind `switch`: only POST,
// only at the fixed path, no handler, once. A stub (`stub: true`) is only a POST owner route.
describe('the switch route kind and the U3 stubs (U3-c, I-4)', () => {
  const answer = () => Promise.resolve({ status: 200, body: { status: 'ok' } });

  it('the default registry has exactly one switch route, at the fixed path, with no handler', () => {
    const routes = createLocalUiRoutes().routes();
    const switches = routes.filter((r) => r.presence === 'switch');
    expect(switches.map((r) => `${r.method} ${r.path}`)).toEqual([`POST ${AGENTS_SWITCH_PATH}`]);
    expect(AGENTS_SWITCH_PATH).toBe('/api/ui/agents/switch');
    expect('handler' in (switches[0] as object)).toBe(false);
  });

  it('no other path, method, handler or second route can use the switch kind', () => {
    const route = (over: Record<string, unknown>) =>
      ({
        method: 'POST',
        path: AGENTS_SWITCH_PATH,
        presence: 'switch',
        ...over,
      }) as unknown as LocalUiRoute;
    for (const path of [
      '/api/ui/agents',
      '/api/ui/agents/label',
      '/api/ui/rules',
      `${AGENTS_SWITCH_PATH}/x`,
    ]) {
      const registry = new LocalUiRouteRegistry();
      expect(() => registry.register(route({ path })), path).toThrow(/switch/);
    }
    for (const method of ['GET', 'PUT', 'PATCH', 'DELETE']) {
      expect(() => new LocalUiRouteRegistry().register(route({ method })), method).toThrow(
        /switch/,
      );
    }
    expect(() => new LocalUiRouteRegistry().register(route({ handler: answer }))).toThrow(
      /handler/,
    );
    const registry = new LocalUiRouteRegistry();
    registry.register(route({}));
    expect(() => registry.register(route({}))).toThrow(/switch/);
    expect(registry.routes()).toHaveLength(1);
  });

  it('a stub is only a POST owner route; a POST without presence is still refused at the U3 paths', () => {
    for (const over of [
      { method: 'GET', presence: false },
      { method: 'POST', presence: 'reveal' },
      { method: 'PUT', presence: true },
      { method: 'POST', presence: true, stub: 'yes' },
    ]) {
      const registry = new LocalUiRouteRegistry();
      expect(
        () =>
          registry.register({
            path: '/api/ui/agents/label',
            handler: answer,
            stub: true,
            ...over,
          } as never),
        JSON.stringify(over),
      ).toThrow();
    }
    for (const path of [
      '/api/ui/agents',
      '/api/ui/agents/label',
      '/api/ui/agents/remove',
      '/api/ui/apps/apply',
    ]) {
      expect(() =>
        new LocalUiRouteRegistry().register({
          method: 'POST',
          path,
          presence: false,
          handler: answer,
        } as never),
      ).toThrow(/presence/);
    }
    const stubs = createLocalUiRoutes()
      .routes()
      .filter((r) => r.presence === true && r.stub === true)
      .map((r) => r.path);
    // U3-d replaced the stubs of POST /api/ui/agents and /api/ui/agents/label; U3-e the remove one;
    // U3-f those of POST /api/ui/apps/apply and /api/ui/apps/disconnect. No stubs remain.
    expect(stubs).toEqual([]);
  });
});

// U3-e (D-138, 08 §1): removing an agent is the seventh named route kind `remove`: only POST, only
// at its fixed path, no handler, once. U3-e replaces U3-c's stub (it is never registered twice).
describe('the remove route kind (U3-e, I-4)', () => {
  const answer = () => Promise.resolve({ status: 200, body: { status: 'ok' } });
  const route = (over: Record<string, unknown>) =>
    ({
      method: 'POST',
      path: AGENTS_REMOVE_PATH,
      presence: 'remove',
      ...over,
    }) as unknown as LocalUiRoute;

  it('the default registry has exactly one remove route, at the fixed path, with no handler', () => {
    const removes = createLocalUiRoutes()
      .routes()
      .filter((r) => r.path === AGENTS_REMOVE_PATH);
    expect(removes.map((r) => `${r.method} ${r.presence}`)).toEqual(['POST remove']);
    expect(AGENTS_REMOVE_PATH).toBe('/api/ui/agents/remove');
    expect('handler' in (removes[0] as object)).toBe(false);
  });

  it('no other path, method, handler or second route can use the remove kind', () => {
    for (const path of ['/api/ui/agents', '/api/ui/agents/label', `${AGENTS_REMOVE_PATH}/x`]) {
      expect(() => new LocalUiRouteRegistry().register(route({ path })), path).toThrow(/remove/);
    }
    for (const method of ['GET', 'PUT', 'PATCH', 'DELETE']) {
      expect(() => new LocalUiRouteRegistry().register(route({ method })), method).toThrow(
        /remove/,
      );
    }
    expect(() => new LocalUiRouteRegistry().register(route({ handler: answer }))).toThrow(
      /handler/,
    );
    const registry = new LocalUiRouteRegistry();
    registry.register(route({}));
    expect(() => registry.register(route({}))).toThrow(/remove/);
    expect(registry.routes()).toHaveLength(1);
  });
});

// U3-invite (08 §4): the handoff is the eighth named kind: only POST, only at its fixed path, no
// handler, once. The join screen's accept is an ordinary presence route; "Not now" the invite kind.
describe('the handoff route kind and the join routes (U3-invite, I-4)', () => {
  const HANDOFF = '/api/ui/join/handoff';
  const route = (over: Record<string, unknown>): LocalUiRoute =>
    ({ method: 'POST', path: HANDOFF, presence: 'handoff', ...over }) as unknown as LocalUiRoute;

  it('the default registry has the handoff routes with no handler; accept needs presence', () => {
    const routes = createLocalUiRoutes().routes();
    const handoffs = routes.filter((r) => r.presence === 'handoff');
    // APP-CONTINUITY: the join handoff, the desktop app's takeover and terminal `ui`'s show.
    expect(handoffs.map((r) => `${r.method} ${r.path}`)).toEqual([
      `POST ${HANDOFF}`,
      'POST /api/ui/host/yield',
      'POST /api/ui/host/show',
    ]);
    for (const h of handoffs) expect('handler' in (h as object)).toBe(false);
    expect(routes.find((r) => r.path === '/api/ui/join/accept')).toMatchObject({
      method: 'POST',
      presence: true,
    });
    expect(routes.find((r) => r.path === '/api/ui/join')).toMatchObject({
      method: 'GET',
      presence: false,
    });
    expect(routes.find((r) => r.path === '/api/ui/join/dismiss')).toMatchObject({
      presence: 'invite',
      step: 'dismiss',
    });
  });

  it('no other path, method, handler or second route can use the handoff kind', () => {
    for (const path of ['/api/ui/join', '/api/ui/join/accept', `${HANDOFF}/x`, '/api/ui/invites']) {
      expect(() => new LocalUiRouteRegistry().register(route({ path })), path).toThrow(/handoff/);
    }
    for (const method of ['GET', 'PUT', 'PATCH', 'DELETE']) {
      expect(() => new LocalUiRouteRegistry().register(route({ method })), method).toThrow(
        /handoff/,
      );
    }
    expect(() =>
      new LocalUiRouteRegistry().register(route({ handler: () => Promise.resolve() })),
    ).toThrow(/handler/);
    const registry = new LocalUiRouteRegistry();
    registry.register(route({}));
    expect(() => registry.register(route({}))).toThrow(/handoff/);
    expect(registry.routes()).toHaveLength(1);
  });

  it('the dismiss step is only at its fixed path', () => {
    const answer = () => Promise.resolve({ status: 200, body: {} });
    expect(() =>
      new LocalUiRouteRegistry().register({
        method: 'POST',
        path: '/api/ui/invites',
        presence: 'invite',
        step: 'dismiss',
        handler: answer,
      } as never),
    ).toThrow(/invite/);
  });
});
