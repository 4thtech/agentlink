// BETA-060-LIMITS (07 §5.4 Limits): a class on one network. Runs in its own Miniflare project
// (vitest.config.ts `drop-class`) with no limit overridden, so it meets the shipped limits together:
// 40 first-time senders behind one address each send a file, and no other cap stops them.
// The timeout is wide because a shared CI runner answers each of the ~200 requests in hundreds of
// milliseconds, not in milliseconds.
import { SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { createSha256, encodeBase64url, encodeHex, encodeUtf8 } from '@4thtech-io/crypto';
import { signDropAuthorization } from '@4thtech-io/crypto/testing';

const HOST = 'https://drop.test';
const IP = '192.0.2.77';
const MiB = 1024 * 1024;

function dropKey(n: number): Uint8Array {
  const key = new Uint8Array(32);
  key[0] = 0x55;
  key[31] = n;
  return key;
}

async function signedPost(
  key: Uint8Array,
  path: string,
  fields: Record<string, unknown>,
): Promise<Response> {
  const url = `${HOST}${path}`;
  const ts = Math.floor(Date.now() / 1000);
  const nonce = encodeBase64url(crypto.getRandomValues(new Uint8Array(16)));
  const text = JSON.stringify({ v: 1, ...fields, nonce, ts });
  const { authorization } = signDropAuthorization(
    key,
    { method: 'POST', url, body: encodeUtf8(text) },
    ts,
  );
  return SELF.fetch(url, {
    method: 'POST',
    headers: { authorization, 'content-type': 'application/json', 'cf-connecting-ip': IP },
    body: text,
  });
}

const requestUpload = (key: Uint8Array, size: number): Promise<Response> =>
  signedPost(key, '/v1/upload', { size, expiresAt: Math.floor(Date.now() / 1000) + 86_400 });

describe('a class behind one address, with the shipped limits', () => {
  it('40 first-time senders each send a file; the 41st waits, the 40 keep working', async () => {
    const data = new Uint8Array(300_000).fill(7);
    const ciphertextSha256 = encodeHex(createSha256().update(data).digest());
    for (let n = 1; n <= 40; n += 1) {
      const granted = await requestUpload(dropKey(n), data.length);
      expect(granted.status, `sender ${String(n)}`).toBe(201);
      const { objectId, uploadUrl } = (await granted.json()) as {
        objectId: string;
        uploadUrl: string;
      };
      const put = await SELF.fetch(uploadUrl, {
        method: 'PUT',
        body: data,
        headers: { 'cf-connecting-ip': IP },
      });
      expect(put.ok).toBe(true);
      await put.arrayBuffer();
      const committed = await signedPost(dropKey(n), `/v1/o/${objectId}/commit`, {
        objectId,
        ciphertextSha256,
      });
      expect(committed.ok).toBe(true);
      await committed.arrayBuffer();
    }
    const waiting = await requestUpload(dropKey(41), data.length);
    expect(waiting.status).toBe(429);
    expect(await waiting.json()).toEqual({ error: 'rate_limited', retryable: true });
    // Each of the 40 may also send a file of the largest size: no shared cap is near.
    for (let n = 1; n <= 40; n += 1) {
      const largest = await requestUpload(dropKey(n), 100 * MiB);
      expect(largest.status, `sender ${String(n)}`).toBe(201);
      await largest.arrayBuffer();
    }
  }, 240_000);
});
