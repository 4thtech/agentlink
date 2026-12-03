// `agentlink mcp` (06 §1, §8; M1-9c): the stdio MCP server for one local agent. It opens the agent
// the way every command does (M1-9k `openAgent`: one KeyStore, one store file shared with the other
// harnesses' servers and the owner's CLI), binds the tool registry to stdin and stdout, and closes
// the agent when the client closes stdin.
//
// - stdout carries only the MCP protocol: nothing else may write to it (the logger writes to stderr
//   in Node; the CLI output channel is never used here, src/output.ts).
// - When the agent is not set up, the server still starts and every tool answers `needs_setup` with
//   the runtime's fixed copy, so the agent can tell the user what to run.
// - The handlers get M1-9k's `approvalNextStep` through their context (06 §1: packages/mcp-tools may not
//   import it).
// - The background loop (M1-9r, loop.ts): when the agent is set up, the server competes for the
//   agent's publisher lease and, while it holds it, keeps receiving, processing and delivering. On
//   close the loop stops and releases the lease before the agent closes. `agentlink://inbox`
//   notifications are optional (06 §6).
// - M1-11a-b, the local approval UI (approval-ui.ts): when the agent is set up, the handlers get an
//   `approvalLink` that starts the local approval server on the first `pending_approval` and reuses
//   it; the result then carries the approval page's url next to the `agentlink approve` command. On
//   close the server stops after the loop and before the agent closes (its source reads the store).
// - M1-11s-b, the local UI app (D-118): the same server serves the app embedded in this build
//   (local-ui-assets.ts) at /settings and /first-run, with the agent's core client for its API.
// - M1-11b-6: owner setup on the first-run page is wired (local-ui-wiring.ts) only for a keychain
//   agent while no owner exists anywhere, the file-KeyStore owner files included; checked each
//   time the server starts.
// - M1-11b-8: once per start, while that setup may be wired and on a machine with a display, the
//   start opens the first-run page through the OS opener (first-run-on-start.ts); the tools answer
//   as before and never see the link.
import { homedir } from 'node:os';
import { dirname } from 'node:path';
import process from 'node:process';
import type { Readable, Writable } from 'node:stream';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { createLogger, type Logger } from '@4thtech-io/log';
import { osNotifier, pidAlive, startApprovalServer, type AgentStore } from '@4thtech-io/node';
import { nodeProcessRelayLink, type ProcessRelayLink } from '../runtime/relay-link.js';
import { approvalNextStep } from '../approval/next-step.js';
import { createUiApprovalSource } from '../approval/ui-source.js';
import { EXIT_OK, type CommandHandler } from '../dispatch.js';
import {
  nodeRuntimeDeps,
  openAgent,
  type OpenAgentOptions,
  type OpenAgentResult,
  type OpenedAgent,
} from '../runtime/index.js';
import { notifyPrefsInForce } from '@4thtech-io/types/ui-contract/notifications';
import { readUiSettingsFile } from '../runtime/agent-dir.js';
import { desktopAlertsOwner, osApprovalAlertsOn } from '../runtime/desktop-alerts-record.js';
import { createOtherIdAlerts, type OtherIdAlerts } from '../runtime/other-id-alerts.js';
import { cliVersion } from '../runtime/cli-version.js';
import { freeCreditsClaimOf } from '../runtime/free-credits.js';
import { cliPrefix } from '../runtime/cli-prefix.js';
import { ownerKnownAbsent } from '../runtime/owner-on-machine.js';
import { coreToolClient, type HandlerEnvironment, type ToolContext } from '@4thtech-io/mcp-tools';
import { createApprovalUi, type ApprovalUi } from './approval-ui.js';
import { approvalWaitMsFor } from './approval-wait.js';
import { openFirstRunOnStart, type DisplayEnv } from './first-run-on-start.js';
import { firstRunReady, localUiOptions, logOwnerSetupEvent } from './local-ui-wiring.js';
import { McpHeartbeat, type HeartbeatSession } from './heartbeat.js';
import {
  attachInboxResource,
  BackgroundLoop,
  type BackgroundLoopOptions,
  type LoopTimers,
} from './loop.js';
import { createMcpServer } from './server.js';

export interface McpCommandDeps {
  readonly openAgent: (options: OpenAgentOptions) => Promise<OpenAgentResult>;
  /** The transport; stdio by default. Tests pass an in-memory one. */
  readonly transport: () => Transport;
  readonly version: string;
  readonly logger?: Logger;
  /** Unix seconds. */
  readonly clock?: () => number;
  /** Background loop settings (tests: manual timers, short intervals). */
  readonly loop?: Pick<
    BackgroundLoopOptions,
    'timers' | 'leaseIntervalMs' | 'syncIntervalMs' | 'passBudgetMs'
  >;
  /**
   * M1-11a-b: the local approval UI for an opened agent (started on demand, closed with the
   * server). Without it, `pending_approval` results carry the CLI command only (M1a).
   */
  readonly approvalUi?: (agent: OpenedAgent, logger: Logger) => ApprovalUi;
  /**
   * NOTIFY-ALL-IDS: the OS alerts for this ID's new messages and files while the desktop app alerts
   * for another ID (runtime/other-id-alerts.ts). Started with the server, stopped with it.
   */
  readonly otherIdAlerts?: (
    agent: OpenedAgent,
    logger: Logger,
    holdsLease: () => boolean,
  ) => OtherIdAlerts;
  /**
   * M1-11b-8: true only while owner setup may be wired for the opened agent (fail closed). With
   * it and the approval UI, the start opens the first-run page once (first-run-on-start.ts).
   */
  readonly firstRunAvailable?: (agent: OpenedAgent) => Promise<boolean>;
  /** M1-11b-8: where the display check looks (default: this process's env and platform). */
  readonly display?: { readonly env: DisplayEnv; readonly platform: string };
  /**
   * W4-LIVE-STATUS (06 §6 "MCP session heartbeat"): the session row of an opened agent (core
   * `McpSession`) and the beat timers (tests). Without it, no row is written.
   */
  readonly heartbeat?: {
    readonly session: (agent: OpenedAgent) => HeartbeatSession | undefined;
    readonly timers?: LoopTimers;
  };
  /**
   * RELAY-SHARED-CONN L4 (D-159 (1), (8)): this process's shared relay link, started before the
   * agent opens (so its pool is built on it) and closed last on exit. A start that fails never stops
   * the server (the agent uses its own connections). Absent: none (tests).
   */
  readonly relayLink?: ProcessRelayLink;
}

const systemClock = (): number => Math.floor(Date.now() / 1000);

/** The handler context for an opened agent. */
export function agentToolContext(
  agent: OpenedAgent,
  logger: Logger,
  clock: () => number = systemClock,
  approvalUi?: ApprovalUi,
): ToolContext {
  return Object.freeze<ToolContext>({
    client: coreToolClient(agent.client, {
      ...(agent.files === undefined ? {} : { files: agent.files }),
      ...(agent.proofs === undefined ? {} : { proofs: agent.proofs }),
      ...(agent.freeCredits === undefined ? {} : { freeCredits: agent.freeCredits }),
    }),
    clock,
    logger,
    agentName: agent.name,
    approvalNextStep: (approvalId: string) => approvalNextStep(approvalId, agent.name),
    // No fixed result origin: only the local UI link's own origin, added with it (M1-11a-b).
    urlOrigins: Object.freeze([]),
    ...(approvalUi === undefined
      ? {}
      : {
          approvalLink: (approvalId: string) => approvalUi.link(approvalId),
          // ATT-ALLOW-LINK: the no-folder result's link to Settings > Files (Send folder filled in).
          allowFolderLink: () => approvalUi.allowFolderLink(),
          // RET-7: an agentlink_tidy proposal's link to Settings > Storage (its filter only).
          tidyLink: (page: string) =>
            approvalUi.tidyLink === undefined
              ? Promise.resolve(undefined)
              : approvalUi.tidyLink(page),
        }),
    // M1-36a-b: the no-owner text names the command that works here, and `owner init` on a
    // machine known to have no owner (folder names and file presence only; never a key).
    cliPrefix: cliPrefix(),
    ownerExists: async () =>
      (await ownerKnownAbsent(dirname(agent.paths.root), agent.name)) ? false : undefined,
  });
}

export function createMcpCommand(deps: McpCommandDeps): CommandHandler {
  return async ({ parsed }) => {
    const logger = deps.logger ?? createLogger({ name: 'mcp' });
    await deps.relayLink?.start().catch(() => undefined);
    const opened = await deps.openAgent({
      ...(parsed.agent === undefined ? {} : { agent: parsed.agent }),
      logger,
    });
    const agent = opened.status === 'ok' ? opened.agent : undefined;
    const approvalUi = agent === undefined ? undefined : deps.approvalUi?.(agent, logger);
    const env: HandlerEnvironment =
      opened.status === 'ok'
        ? agentToolContext(opened.agent, logger, deps.clock, approvalUi)
        : { needsSetup: { message: opened.message }, logger };

    // W4-LIVE-STATUS: every server of a set-up agent, lease holder or not, keeps a session row.
    const session = agent === undefined ? undefined : deps.heartbeat?.session(agent);
    const heartbeat =
      session === undefined ? undefined : new McpHeartbeat(session, deps.heartbeat?.timers);
    // M1-36j (D4): only with the approval page can a call wait for the owner's decision.
    // M1-36h: `--advanced` (the user's own harness config) serves the Advanced tool surface.
    const server = createMcpServer(env, deps.version, {
      ...(approvalUi === undefined ? {} : { approvalWaitMs: approvalWaitMsFor }),
      ...(parsed.values['advanced'] === true ? { advanced: true } : {}),
      ...(heartbeat === undefined ? {} : { heartbeat }),
    });
    const loop =
      agent === undefined
        ? undefined
        : new BackgroundLoop({
            ...deps.loop,
            client: agent.client,
            logger,
            onInboxChanged: attachInboxResource(server, agent.client.inbox),
          });
    const closed = new Promise<void>((resolve) => {
      server.onclose = resolve;
    });
    let firstRun: Promise<boolean> | undefined;
    let otherIds: OtherIdAlerts | undefined;
    try {
      await server.connect(deps.transport());
      logger.info('mcp server started', { setUp: agent !== undefined });
      loop?.start();
      otherIds =
        agent === undefined
          ? undefined
          : deps.otherIdAlerts?.(agent, logger, () => loop?.holding === true);
      otherIds?.start();
      // M1-11b-8: once per start, in the background (the tools answer meanwhile); never a tool.
      const available = deps.firstRunAvailable;
      if (agent !== undefined && approvalUi !== undefined && available !== undefined) {
        const display = deps.display ?? { env: process.env, platform: process.platform };
        firstRun = openFirstRunOnStart({
          available: () => available(agent),
          ui: approvalUi,
          logger,
          env: display.env,
          platform: display.platform,
        });
      }
      await closed;
    } finally {
      // Stop the passes and release the lease while the store is still open (06 §6), then the
      // approval server, whose source reads the same store (M1-11a-b). A first-run open still
      // under way finishes first (it never throws).
      otherIds?.stop();
      await loop?.stop();
      // W4-LIVE-STATUS (06 §6 "Exit"): the session row goes after the lease, before the agent.
      await heartbeat?.stop();
      await firstRun;
      await approvalUi?.close();
      await agent?.close();
      // RELAY-SHARED-CONN: the link goes last (the others re-race; D-159 (8)).
      await deps.relayLink?.close().catch(() => undefined);
    }
    return EXIT_OK;
  };
}

/** Where the stdio transport reads, writes and hears shutdown signals. Tests pass their own. */
export interface StdioSource {
  readonly stdin: Readable;
  readonly stdout: Writable;
  /** Emits `SIGTERM` and `SIGINT` (the process in production). */
  readonly signals: Pick<NodeJS.EventEmitter, 'once'>;
}

/**
 * The stdio transport. The SDK's transport does not watch for the end of stdin, so the server is
 * closed here when the client closes the pipe (06 §6: clean shutdown on stdin close). A harness
 * that stops the server with SIGTERM or SIGINT gets the same clean shutdown: the loop stops and the
 * lease is released before the agent closes.
 */
export function stdioTransport(io?: StdioSource): Transport {
  // Without `io`: the SDK's own process stdin and stdout (the only writer of stdout, see above).
  const transport =
    io === undefined ? new StdioServerTransport() : new StdioServerTransport(io.stdin, io.stdout);
  const stdin = io?.stdin ?? process.stdin;
  const signals = io?.signals ?? process;
  const close = (): void => {
    transport.close().catch(() => undefined);
  };
  stdin.once('end', close);
  stdin.once('close', close);
  signals.once('SIGTERM', close);
  signals.once('SIGINT', close);
  return transport;
}

/** The production `agentlink mcp` handler: stdio, the real runtime, the local approval UI. */
/**
 * W4-LIVE-STATUS (06 §6): this process's session row; other processes' pids get signal 0 only.
 * W4-WIRE-3: exported so every host of `createMcpCommand` (the e2e harnesses too) writes the same
 * row as `agentlink mcp`; without it no row is written and the app shows the AI app Not running.
 */
export const processHeartbeat: NonNullable<McpCommandDeps['heartbeat']> = Object.freeze({
  // WP-13 (F45): the row carries the version this process runs, so the app can say "Restart {app}
  // to use the new version" after an update.
  session: (agent: OpenedAgent) =>
    agent.client.mcpSession({
      pid: process.pid,
      pidAlive: (pid: number) => pidAlive(pid),
      version: cliVersion(),
    }),
});

export const mcpCommand = (version: string): CommandHandler => {
  // The approval source reads the agent's store and opens its sealed rows (M1-11a ui-source.ts),
  // so the store the runtime opens is kept here, as the owner commands do (commands/owner/deps.ts).
  let opened: AgentStore | undefined;
  // M1-11b-8: whether the approval server last started had owner setup wired (firstRunReady).
  let setupWired = false;
  return createMcpCommand({
    openAgent: (options) =>
      openAgent({
        ...options,
        deps: {
          ...nodeRuntimeDeps,
          openStore: async (backend, agentId, path) => {
            opened = await nodeRuntimeDeps.openStore(backend, agentId, path);
            return opened;
          },
        },
      }),
    transport: () => stdioTransport(),
    version,
    heartbeat: processHeartbeat,
    relayLink: nodeProcessRelayLink({}),
    // NOTIFY-ALL-IDS: this process already holds this ID's keys and store; the alert only reads what
    // it holds (flow events, owner-given names), while the desktop app alerts for another ID.
    otherIdAlerts: (agent, _logger, holdsLease) =>
      createOtherIdAlerts({
        agentName: agent.name,
        leader: holdsLease,
        desktopOwner: () => desktopAlertsOwner(homedir()),
        prefs: async () => notifyPrefsInForce((await readUiSettingsFile(homedir()))?.notify),
        events: async (since, until) => {
          const flow = await agent.client.messages.flowEvents(since, until);
          return {
            events: flow.events.map((e) => ({
              contactId: e.contactId,
              direction: e.direction,
              kind: e.kind,
              at: e.at,
            })),
            capped: flow.capped,
          };
        },
        ownerNames: async (refs) => {
          const wanted = new Set(refs);
          const out = new Map<string, string>();
          for (const c of await agent.client.contacts.list()) {
            // I-5: only a name the owner gave; a contact's own (self-declared) name never.
            if (!wanted.has(c.id) || c.display.nameSource !== 'owner') continue;
            const name = c.display.name.trim();
            if (name !== '') out.set(c.id, name);
          }
          return out;
        },
        notify: (lines) => osNotifier(lines),
        now: systemClock,
      }),
    approvalUi: (agent, logger) => {
      const store = opened;
      return createApprovalUi({
        agentName: agent.name,
        logger,
        firstRunWired: () => setupWired,
        start: async () => {
          if (store === undefined) throw new Error('approval ui: no store');
          const source = createUiApprovalSource(
            {
              name: agent.name,
              client: agent.client,
              store: store.store,
              cipher: store.cipher,
              // The MCP server owns the agent's lifetime; the source never closes it.
              close: () => Promise.resolve(),
            },
            { now: systemClock },
          );
          // M1-11b-6: the app, and owner setup only while no owner exists anywhere.
          // M1-11s-a-d: the version the status bar's health read answers.
          const localUi = {
            ...(await localUiOptions({
              name: agent.name,
              client: agent.client,
              ...(agent.proofs === undefined ? {} : { proofs: agent.proofs }),
              ...(() => {
                const claim = freeCreditsClaimOf(agent.client, agent.proofs, agent.freeCredits);
                return claim === undefined ? {} : { freeCredits: claim };
              })(),
            })),
            version,
          };
          setupWired = firstRunReady(localUi);
          return startApprovalServer({
            source,
            localUi,
            // IR-NOTIFY-1 M-1 (N6): Settings › Notifications › Approvals waiting, read on each alert.
            // N7: never for the ID the running desktop app alerts for (it shows its own notification).
            approvalAlerts: () =>
              osApprovalAlertsOn(
                homedir(),
                agent.name,
                async () =>
                  notifyPrefsInForce((await readUiSettingsFile(homedir()))?.notify).approvals,
              ),
            // Fixed values only (ApprovalServerEvent, I-7).
            onEvent: (event) => {
              logger.debug('approval ui event', { ...event });
              // IR-M1-11s-c-1 L-2: an owner set up from the first-run page is named outside the
              // browser too (a fixed line and the public fingerprint), to compare with
              // `agentlink doctor`.
              logOwnerSetupEvent(logger, event);
            },
          });
        },
      });
    },
    // M1-11b-8: the same check the server's own wiring makes, before any server starts, so a
    // machine with an owner starts nothing at all.
    firstRunAvailable: async (agent) =>
      firstRunReady(
        await localUiOptions({
          name: agent.name,
          client: agent.client,
          ...(agent.proofs === undefined ? {} : { proofs: agent.proofs }),
        }),
      ),
  });
};
