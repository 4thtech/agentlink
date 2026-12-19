// AGREE-PREVIEW: option parsing and guards of the owner preview launcher. No network, no app.
import { describe, expect, it } from 'vitest';
import {
  assertTestnetChains,
  checkPreview,
  checkPreviewEnvironment,
  DEFAULT_ROOTS,
  parsePreviewArgs,
  PreviewRefusal,
  type PreviewEnvironment,
} from '../preview/options.js';

const REAL_HOME = '/Users/owner';
const FOLDER = '/private/var/folders/ab/xyz/T/agentlink-preview-20261203-1400';

const environment = (env: Record<string, string | undefined>): PreviewEnvironment => ({
  env,
  realHome: REAL_HOME,
  allowedRoots: DEFAULT_ROOTS,
  realpath: (p) => p,
});

const good = { HOME: `${FOLDER}/home`, TMPDIR: `${FOLDER}/tmp` };

describe('parsePreviewArgs', () => {
  it('defaults to no proofs and the names Tali and Marko', () => {
    expect(parsePreviewArgs([])).toEqual({
      proofs: 'off',
      chiado: false,
      names: ['Tali', 'Marko'],
    });
  });

  it('accepts --proofs testnet, --chiado and --names in both spellings', () => {
    expect(parsePreviewArgs(['--proofs', 'testnet', '--chiado', '--names=Ana,Bo'])).toEqual({
      proofs: 'testnet',
      chiado: true,
      names: ['Ana', 'Bo'],
    });
    expect(parsePreviewArgs(['--proofs=testnet']).proofs).toBe('testnet');
    expect(parsePreviewArgs(['--proofs', 'pretend']).proofs).toBe('pretend');
    expect(() => parsePreviewArgs(['--proofs', 'pretend', '--chiado'])).toThrow(/needs --proofs/);
  });

  it.each(['mainnet', 'main', 'base', 'live', '', 'TESTNET', 'testnet,mainnet'])(
    'refuses --proofs %j',
    (value) => {
      expect(() => parsePreviewArgs(['--proofs', value])).toThrow(PreviewRefusal);
    },
  );

  it('refuses a missing value, an unknown flag, --chiado without proofs and bad names', () => {
    expect(() => parsePreviewArgs(['--proofs'])).toThrow(/needs a value/);
    expect(() => parsePreviewArgs(['--rpc', 'x'])).toThrow(/Unknown option/);
    expect(() => parsePreviewArgs(['--chiado'])).toThrow(/needs --proofs testnet/);
    expect(() => parsePreviewArgs(['--names', 'Tali'])).toThrow(PreviewRefusal);
    expect(() => parsePreviewArgs(['--names', 'Tali,tali'])).toThrow(/differ/);
    expect(() => parsePreviewArgs(['--names', '<b>,Marko'])).toThrow(PreviewRefusal);
  });
});

describe('assertTestnetChains', () => {
  it('allows Base Sepolia and Chiado, refuses every mainnet', () => {
    expect(() => assertTestnetChains([84532, 10200])).not.toThrow();
    for (const id of [1, 8453, 100, 137]) {
      expect(() => assertTestnetChains([84532, id])).toThrow(/not a test network/);
    }
  });
});

describe('checkPreviewEnvironment', () => {
  it('accepts a fresh preview folder in the system temp area', () => {
    const out = checkPreviewEnvironment(environment(good));
    expect(out.home).toBe(good.HOME);
  });

  it('refuses the real home, a folder inside it, and a folder above it', () => {
    for (const home of [REAL_HOME, `${REAL_HOME}/agentlink-preview-x`, '/Users']) {
      expect(() => checkPreviewEnvironment(environment({ ...good, HOME: home }))).toThrow(
        PreviewRefusal,
      );
    }
  });

  it('refuses a missing, relative or non-temp HOME or TMPDIR', () => {
    expect(() => checkPreviewEnvironment(environment({ TMPDIR: good.TMPDIR }))).toThrow(/HOME/);
    expect(() => checkPreviewEnvironment(environment({ ...good, HOME: 'home' }))).toThrow(/HOME/);
    expect(() =>
      checkPreviewEnvironment(environment({ ...good, HOME: '/opt/agentlink-preview-1/home' })),
    ).toThrow(/not in a temp folder/);
    expect(() =>
      checkPreviewEnvironment(environment({ ...good, TMPDIR: '/tmp/agentlink-preview-1/../..' })),
    ).toThrow(PreviewRefusal);
    expect(() => checkPreviewEnvironment(environment({ ...good, TMPDIR: undefined }))).toThrow(
      /TMPDIR/,
    );
  });

  it('refuses a temp folder that is not a preview folder', () => {
    expect(() => checkPreviewEnvironment(environment({ ...good, HOME: '/tmp/home' }))).toThrow(
      /not a preview folder/,
    );
    expect(() => checkPreviewEnvironment(environment({ ...good, HOME: '/tmp' }))).toThrow(
      PreviewRefusal,
    );
  });

  it('follows links: a temp link that leads into the real home is refused', () => {
    const e: PreviewEnvironment = {
      ...environment(good),
      realpath: (p) => (p.startsWith(good.HOME) ? `${REAL_HOME}/x` : p),
    };
    expect(() => checkPreviewEnvironment(e)).toThrow(/real home/);
  });

  it('refuses AI-app config variables that point outside the preview folder', () => {
    for (const name of ['XDG_CONFIG_HOME', 'CLAUDE_CONFIG_DIR', 'CODEX_HOME', 'AGENTLINK_HOME']) {
      expect(() =>
        checkPreviewEnvironment(environment({ ...good, [name]: `${REAL_HOME}/.config` })),
      ).toThrow(/unset it/);
      expect(() =>
        checkPreviewEnvironment(environment({ ...good, [name]: `${good.HOME}/.cfg` })),
      ).not.toThrow();
    }
  });
});

describe('checkPreview', () => {
  it('returns the options and the folders when everything is fine', () => {
    const out = checkPreview(['--proofs', 'testnet'], environment(good));
    expect(out.options.proofs).toBe('testnet');
    expect(out.tmp).toBe(good.TMPDIR);
  });

  it('refuses mainnet before it looks at the folders', () => {
    expect(() => checkPreview(['--proofs', 'mainnet'], environment({}))).toThrow(/test networks/);
  });
});
