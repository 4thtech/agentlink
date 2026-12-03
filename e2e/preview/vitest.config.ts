// AGREE-PREVIEW: the owner preview runner, kept out of every test run (started only by
// `agree-preview.sh`, by the owner). Same crypto test seam alias as the e2e suites.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const cryptoSource = (file: string): string =>
  decodeURIComponent(new URL(`../../packages/crypto/src/${file}`, import.meta.url).pathname);

export default defineConfig({
  root: fileURLToPath(new URL('..', import.meta.url)),
  resolve: {
    alias: [{ find: /^@4thtech-io\/crypto\/testing$/, replacement: cryptoSource('testing.ts') }],
  },
  test: {
    environment: 'node',
    include: ['preview/**/*.run.ts'],
    testTimeout: 24 * 60 * 60_000,
    hookTimeout: 180_000,
    fileParallelism: false,
  },
});
