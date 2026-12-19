// AGREE-PREVIEW: the owner preview runner (RB-21; plan section 5). Started by `agree-preview.sh`
// (the owner runs it in his own terminal); never started by an agent.
//
// What it runs: two "computers" ("Tali" and "Marko" by default) on the journey harness: each a fresh
// folder under the preview HOME, the keychain stand-in file (never the macOS Keychain), one in-memory
// relay (nothing leaves the Mac for messages), no AI-app settings read or written. They are paired as
// contacts, and two browser windows show the two apps. With `--proofs testnet` the proof platform is
// the shipped one on the TEST networks only (Base Sepolia; Gnosis Chiado with `--chiado`): the real
// test faucet and the real submitter, so free test credits arrive and an agreement records a real test
// proof. Mainnet is refused (options.ts); there is no flag for a custom endpoint.
//
// It stays up until Ctrl+C (or the Terminal window closes).
import { userInfo } from 'node:os';
import process from 'node:process';
import { chromium, type Browser } from 'playwright';
import { afterAll, describe, it } from 'vitest';
import { builtAppFiles } from '../test/app-world.js';
import { FEE_UNITS } from '../../packages/core/src/testing/chain.js';
import {
  agentIdOf,
  askInApp,
  fakeProofNetwork,
  openConversation,
} from '../test/journey/helpers-agree.js';
import { journeyWorld, navTo, pairedOwners } from '../test/journey/world.js';
import {
  assertTestnetChains,
  checkPreview,
  DEFAULT_ROOTS,
  PreviewRefusal,
  SEED_ASK,
  SEED_MESSAGE,
  type PreviewOptions,
} from './options.js';

const PROOFS_LINE = {
  off: 'off',
  pretend: 'pretend (inside this window only: no network, no money)',
  testnet: 'test networks (real test faucet and submitter)',
} as const;

const closers: (() => Promise<unknown>)[] = [];
let browser: Browser | undefined;

/** The arguments after `--` in the launcher's command line (vitest ignores them). */
function previewArgs(): string[] {
  const raw = process.env['AGENTLINK_PREVIEW_ARGS'] ?? '';
  return raw === '' ? [] : raw.split(/\s+/);
}

async function testnetProofs(options: PreviewOptions) {
  const { chainRegistry, autoSelectableChains } =
    await import('../../packages/chain/dist/index.js');
  const { nodeProofs } = await import('../../apps/cli/dist/runtime/proofs.js');
  const configs = options.chiado ? chainRegistry() : autoSelectableChains();
  assertTestnetChains(configs.map((c) => c.chainId));
  if (configs.length === 0) throw new PreviewRefusal('No test network is available in this build.');
  return ({ home }: { home: string }) => nodeProofs({ home, configs });
}

afterAll(async () => {
  for (const close of closers.splice(0).reverse()) await close().catch(() => undefined);
  await browser?.close();
});

describe('agreement preview', () => {
  it(
    'runs two paired apps until stopped',
    async () => {
      const { options } = checkPreview(previewArgs(), {
        env: process.env,
        realHome: userInfo().homedir,
        allowedRoots: DEFAULT_ROOTS,
      });
      const files = builtAppFiles();
      if (files === undefined) throw new Error('Build the local app first (see the runbook).');
      const pretend = options.proofs === 'pretend' ? fakeProofNetwork() : undefined;
      const proofs = options.proofs === 'testnet' ? await testnetProofs(options) : pretend?.proofs;
      const executablePath = process.env['AGENTLINK_TEST_CHROMIUM'];
      // Headed: the owner looks at the two windows. Two windows on his screen, side by side.
      browser = await chromium.launch({
        headless: false,
        ...(executablePath === undefined ? {} : { executablePath }),
      });
      const world = journeyWorld(proofs === undefined ? {} : { proofs });
      const two = await pairedOwners(browser, files, world, closers, options.names);
      // One message the first owner's AI sent to the second, so "Ask to confirm" on a sent message
      // has something to ask about (the composer's "Ask to confirm…" works without it).
      const seeded = await two.mcpA.call('agentlink_send', {
        to: options.names[1],
        text: SEED_MESSAGE,
      });
      if (seeded.structured['status'] !== 'ok') {
        throw new Error('The first message could not be sent. Stop and start the preview again.');
      }
      if (pretend !== undefined) {
        // Pretend credits for both, and one ask already waiting in the first owner's window.
        for (const pc of [two.pcA, two.pcB]) {
          pretend.notary.fund(await agentIdOf(pc), 10n * FEE_UNITS);
        }
        await openConversation(two.b.page, options.names[0]);
        await askInApp(two.b.page, SEED_ASK, options.names[0]);
        await navTo(two.a.page, 'Home');
      }
      // The owner's terminal: the one ready line (no secrets, only names). This file is a listed
      // console channel (eslint.config.mjs CONSOLE_CHANNELS; Wave C audit C5).
      process.stdout.write(
        `\n${options.names[0]} and ${options.names[1]} are ready and paired.\n` +
          `${options.names[0]} already sent ${options.names[1]} one message: "${SEED_MESSAGE}"\n` +
          (pretend === undefined
            ? ''
            : `${options.names[1]} asks ${options.names[0]} to confirm: "${SEED_ASK}"\n`) +
          `Proofs: ${PROOFS_LINE[options.proofs]}.\n` +
          'Press Ctrl+C in this window to stop.\n',
      );
      await new Promise<void>((resolve) => {
        process.once('SIGINT', () => resolve());
        process.once('SIGTERM', () => resolve());
      });
    },
    24 * 60 * 60_000,
  );
});
