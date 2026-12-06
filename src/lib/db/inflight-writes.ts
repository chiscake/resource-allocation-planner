const pending = new Set<Promise<unknown>>();

/** Register a long-running write (solve + persist) so logout can wait for it. */
export function trackWrite<T>(p: Promise<T>): Promise<T> {
  pending.add(p);
  const done = () => {
    pending.delete(p);
  };
  p.then(done, done);
  return p;
}

export function pendingWriteCount(): number {
  return pending.size;
}

/** Resolve when tracked writes settle, or after `timeoutMs` (never rejects). */
export async function waitForWrites(timeoutMs = 8000): Promise<void> {
  if (pending.size === 0) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, timeoutMs);
  });
  await Promise.race([Promise.allSettled([...pending]).then(() => undefined), timeout]);
  if (timer) clearTimeout(timer);
}
