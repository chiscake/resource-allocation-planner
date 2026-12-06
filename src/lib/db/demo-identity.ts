import { DEMO_ACCOUNT_EMAIL, DEMO_ACCOUNT_USER_ID } from '$lib/demo/account';
import { DEMO_REAL_USER_ID_KEY, rememberedDemoUserId } from '$lib/db/demo-session';
import { rekeyOwner } from '$lib/db/rekey-owner';

/**
 * After a real Auth session for demo@: remember its id (so the offline persona reuses it)
 * and move any data written under the fixed/previous offline id onto the real one.
 */
export async function reconcileDemoIdentity(user: {
  id: string;
  email?: string | null;
}): Promise<void> {
  if (user.email?.trim().toLowerCase() !== DEMO_ACCOUNT_EMAIL) return;
  const previous = rememberedDemoUserId();
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(DEMO_REAL_USER_ID_KEY, user.id);
  }
  for (const from of new Set([DEMO_ACCOUNT_USER_ID, previous])) {
    if (from && from !== user.id) await rekeyOwner(from, user.id);
  }
}
