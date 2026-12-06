import { describe, expect, it } from 'vitest';
import { pendingWriteCount, trackWrite, waitForWrites } from '$lib/db/inflight-writes';

describe('inflight writes', () => {
  it('waits for tracked promises', async () => {
    let finished = false;
    trackWrite(
      new Promise<void>((r) =>
        setTimeout(() => {
          finished = true;
          r();
        }, 20),
      ),
    );
    expect(pendingWriteCount()).toBe(1);
    await waitForWrites(1000);
    expect(finished).toBe(true);
    expect(pendingWriteCount()).toBe(0);
  });

  it('gives up after timeout and ignores rejections', async () => {
    trackWrite(new Promise<void>(() => {}));
    const t0 = Date.now();
    await waitForWrites(30);
    expect(Date.now() - t0).toBeGreaterThanOrEqual(25);
  });
});
