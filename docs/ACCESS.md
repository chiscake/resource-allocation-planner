# ACCESS — feature / route matrix

**English only.** Agent-facing map of who can use what, verified against layout/session/offline/guest/connectivity code (not aspirational product copy).

Sources checked: `AppShell` / `AppSidebar` / `AppHeader`, `local-session.ts`, `demo-session.ts`, `guest.ts`, `upload-guest.ts`, `connectivity.svelte.ts`, `online.ts`, `offline-*.ts`, `features.ts`, `platform.ts`, `api/solve.ts`, `venue.ts`, route pages under `src/routes/**` (excl. `/app/test*`).

---

## Columns

| Mode                  | Meaning                                                                                                                                                                                                                                                                                                                 |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Guest**             | No login. Includes guest slot on `/app` (+ `/app/guest`), public catalog use → guest slot, and `/share/[token]`.                                                                                                                                                                                                        |
| **Signed-in online**  | Local Auth session present and Supabase reachable (`isAppOnline()`).                                                                                                                                                                                                                                                    |
| **Signed-in offline** | Local Auth session still in the client store (`getLocalUser` / `getSession`), but browser offline **or** Supabase probe failed (`isAppOffline()`). IndexedDB caches + local solver; dirty rows; on reconnect `syncDirtyTasks` auto-pushes dirty owned tasks (see footnote 14) and the task page keeps manual **Retry**. |
| **Demo**              | Tauri-only offline persona for seeded `demo@example.com`: after Auth fails, local demo session (fixed user id) + bundled public templates. Online, the same email is a normal seeded Auth user (use **Signed-in** columns). Guest path stays separate.                                                                  |

### Cell legend

| Mark        | Meaning                                                     |
| ----------- | ----------------------------------------------------------- |
| **Yes**     | Intended and implemented for that mode.                     |
| **No**      | Not available / blocked / N/A.                              |
| **Partial** | Works with caveats — see footnotes.                         |
| **Login**   | UI reachable but empty / message / redirect; needs session. |
| **Staff**   | Requires `app_metadata.role` `admin` and/or `mod`.          |
| **Flag**    | Hidden unless the named `PUBLIC_*` flag is on.              |

There is **no** Kit `+layout` auth redirect for `/app/*`. Guests can hit most URLs; pages self-gate (redirect, empty list, or `noSession`).

---

## Routes

| Route / surface         | Guest                                                                                                                                          | Signed-in online                                                                       | Signed-in offline                                                                                                | Demo (Tauri offline persona)                                                                                       |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `/`                     | Redirect → `/app` (web). Tauri: → `/onboarding` if first run, else `/app`.                                                                     | Same.                                                                                  | Same (client redirect).                                                                                          | Same as signed-in offline once demo session active.                                                                |
| `/onboarding`           | Tauri only; web → `/`. Guest / login CTAs.                                                                                                     | Same.                                                                                  | Same.                                                                                                            | No dedicated Demo CTA (silent contract; memo next to exe). Guest vs login unchanged.                               |
| `/login`                | Yes (login / register / MFA). Shows guest-upload hint when slot worth uploading.                                                               | Yes (can re-auth).                                                                     | **Partial**¹ — Auth HTTP needed; local session may already exist.                                                | **Yes**¹⁰ — try Auth first; on failure Tauri + `demo@example.com` + seed password → offline demo session → `/app`. |
| `/app` home             | **Yes** — embedded `GuestWorkspace` (localStorage slot). Public-templates CTA + login upsell.                                                  | Yes — recent tasks (≤6) + recent templates; guest-upload retry banner if slot pending. | **Partial**² — recent from IDB task cache; recent templates cleared; refresh bar + offline hint.                 | Like signed-in offline + header warning badge (click → retry online Auth). Empty recent until tasks from catalog.  |
| `/app/guest`            | Yes — same `GuestWorkspace` as home guest.                                                                                                     | Same component (rarely linked).                                                        | Same (local-only).                                                                                               | N/A (demo uses signed-in chrome, not guest slot).                                                                  |
| `/app/create`           | **Login** → `/login`.                                                                                                                          | Yes — sessionStorage draft; DB / IDB on first solve.                                   | **Partial**³ — draft + local solve; root may land dirty in IDB; sensitivity kids need cloud insert.              | Same as signed-in offline (local dirty roots).                                                                     |
| `/app/tasks`            | **Login** — `noSession` empty.                                                                                                                 | Yes — owned roots; dirty IDB-only roots merged into the list¹².                        | **Partial**² — IDB list (LRU ≤20) + dirty badges; manual refresh.                                                | Same as signed-in offline (+ merge when back online)¹².                                                            |
| `/app/task/[id]`        | **No** useful access (needs Auth + RLS); may 404 / fail load.                                                                                  | Yes — owner edit **or** soft-locked / grantee `SharedTaskViewer`.                      | **Partial**⁴ — cached tree + local solve + dirty + Retry; share/soft-lock from IDB; legacy cache fail-closes RO. | Same as signed-in offline for own cached tasks.                                                                    |
| `/app/templates`        | **Login** — `noSession`.                                                                                                                       | Yes — personal templates.                                                              | **Partial**² — personal IDB cache; create blank → `localOnly` dirty; publish flows need online.                  | Same as signed-in offline.                                                                                         |
| `/app/templates/[id]`   | **Login** → `/login` if no session.                                                                                                            | Yes — view/edit; staff review when pending.                                            | **Partial**⁵ — cached model; dirty save + Retry; publish/withdraw/moderate disabled offline.                     | Same as signed-in offline.                                                                                         |
| `/app/public-templates` | **Yes** — browse catalog; **Use** → guest slot on `/app`.                                                                                      | Yes — use → `/app/create`; copy/edit; staff publish/remove.                            | **Partial**² — catalog from IDB public cache if previously fetched; mutations need online.                       | **Yes**¹⁰ — empty IDB → seed bundled catalog (incl. Task 13); **Use** → local dirty task (no cloud).               |
| `/app/moderation`       | No (staff nav hidden).                                                                                                                         | **Staff** (`admin`\|`mod`) else → `/app`.                                              | **No** practical — `getUser` + live queue.                                                                       | **No** (demo role `user`).                                                                                         |
| `/app/admin`            | No.                                                                                                                                            | **Staff** `admin` only (else empty deny).                                              | **No** — Edge `admin-users` / Auth Admin.                                                                        | **No**.                                                                                                            |
| `/app/org`              | Locked nav → login.                                                                                                                            | **Flag** `PUBLIC_SHOW_ORGS` else → `/app`.                                             | **No** — live membership query.                                                                                  | **No** (flag + no membership).                                                                                     |
| `/app/compare`          | **Login** → `/login` via `getLocalUser` (same pattern as graph).                                                                               | Yes — ≤4 nodes, saved comparisons.                                                     | **Partial**¹¹ — views + picker from IDB task cache; saved comparisons in local meta store.                       | Same as signed-in offline¹¹.                                                                                       |
| `/app/graph`            | → `/login` via `getLocalUser`.                                                                                                                 | Yes — lineage canvas.                                                                  | **Partial**¹¹ — lineage from cached task trees (fork sources may be missing).                                    | Same as signed-in offline¹¹.                                                                                       |
| `/app/trash`            | Locked nav → login; page queries session user’s trash.                                                                                         | Yes — soft-deleted roots (+ org trash when orgs flag).                                 | **No** — live soft-delete tables.                                                                                | **No**.                                                                                                            |
| `/app/notifications`    | Bell always in chrome; inbox empty without session.                                                                                            | Yes — poll 60s + focus.                                                                | **No** — live notifications.                                                                                     | **No**.                                                                                                            |
| `/app/settings`         | **Web:** chrome settings hidden. **Tauri:** chrome settings shown; page sign-in CTA + server / local-data reset (no profile / MFA / sessions). | Yes — profile, TOTP 2FA, device sessions revoke (+ Tauri server / local reset).        | **Partial**¹ — local session gates UI; MFA / revoke need Auth + Edge.                                            | **Partial** — chrome shows signed-in; MFA/profile cloud actions fail until online Auth.                            |
| `/share/[token]`        | **Yes** — RO model/result/what-if via `get_shared_node`; comments **read-only** + login link.                                                  | Yes — same viewer; comments writable via share-token RPCs; no fork on public page.     | **No** — RPC requires Supabase.                                                                                  | **No**.                                                                                                            |

`/app/test*` — scratch only; out of product matrix.

---

## In-task / workspace actions

Applies to guest slot (`GuestWorkspace`), `/app/create`, and `/app/task/[id]` owner-editable workspace unless noted.

| Action                                                  | Guest                                                               | Signed-in online                                                | Signed-in offline                                                                                   | Demo (Tauri offline persona)                 |
| ------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Edit LP matrix                                          | Yes (localStorage)                                                  | Yes (unless soft-locked while shared)                           | Yes on cached owner task only when IDB says unlocked⁴                                               | Same as signed-in offline                    |
| Solve **lp** / **ipm** / **ga** (local)                 | Yes (`solveLocal`)                                                  | Yes (default venue local)                                       | Yes                                                                                                 | Yes                                          |
| Solve **dln**                                           | **Flag** UI `PUBLIC_SHOW_DLN`; engine still accepts `dln` if forced | Same                                                            | Same                                                                                                | Same                                         |
| Cloud one-shot Edge solve                               | No (`showCloudSplit` off)                                           | Yes (create/task split button); fails → local fallback          | **No** — `resolveVenue` forces local when offline                                                   | **No**                                       |
| Sensitivity / what-if pack                              | Yes (in guest `what_if_state`)                                      | Yes (child `solve_nodes`)                                       | **Partial**⁶ — local compute OK; pack kept as local kids (IDB, table visible) and uploaded on Retry | Same as signed-in offline                    |
| Interactive what-if row → table                         | Yes (guest memory)                                                  | Yes                                                             | **Partial**⁶                                                                                        | Same as signed-in offline                    |
| Create task from interactive scenario                   | No (login hint)                                                     | Yes                                                             | Needs online create path                                                                            | Needs online / local create path as offline  |
| Stability / sensitivity **ranges** UI (RHS / cⱼ charts) | Yes when result present                                             | Yes                                                             | Yes (client-side from result)                                                                       | Yes                                          |
| CSV import / export model                               | Yes (`ModelCsvActions`)                                             | Yes when editable                                               | Yes when editable offline                                                                           | Yes when editable                            |
| Excel + PDF result export                               | Yes (`ResultExportActions`)                                         | Yes                                                             | Yes (client-side)                                                                                   | Yes                                          |
| Share link / email-UUID grant                           | No                                                                  | Yes (owner `SharePanel`)                                        | **No** — cleared offline; needs live share tables                                                   | **No**                                       |
| Soft-lock while shared                                  | N/A                                                                 | Yes — content updates blocked; RO viewer + fork from header     | **Partial**⁴ — IDB `shareState` honored; missing/legacy → fail-closed RO; viewer from local session | Same as signed-in offline                    |
| Fork (“Создать копию”)                                  | No                                                                  | Yes (owner or grantee flows that expose fork)                   | **No** — insert new tree online                                                                     | **No**                                       |
| Comments                                                | No on guest workspace                                               | Yes on owned/unlocked task; RO when locked; share page as above | **No**¹³ — live comments / RPCs; muted offline hint (no raw fetch errors)                           | **No**¹³                                     |
| Org attach / visibility                                 | No                                                                  | **Flag** `PUBLIC_SHOW_ORGS`                                     | **No**                                                                                              | **No**                                       |
| Favorite / rename / soft-delete                         | No                                                                  | Yes (owner; delete also when locked)                            | **Partial** — local UI may run; cloud write → dirty/Retry or fail                                   | Same as signed-in offline                    |
| Upload guest slot on login                              | After login (`uploadGuestIfAny`); home Retry if failed              | N/A                                                             | Needs online Auth + insert                                                                          | N/A for offline demo; runs after online Auth |

---

## Role limits

App roles live in JWT `app_metadata.role` / `profiles.role`: **`user` | `mod` | `admin`**. Org roles (`org_owner` | `member`) are separate — see `docs/DATA_MODEL.md`.

| Capability                                                 | `user`                                           | `mod` | `admin` |
| ---------------------------------------------------------- | ------------------------------------------------ | ----- | ------- |
| Own tasks / templates / compare / graph / trash / settings | Yes                                              | Yes   | Yes     |
| Public catalog browse / use                                | Yes                                              | Yes   | Yes     |
| Moderation queue `/app/moderation`                         | No                                               | Yes   | Yes     |
| Direct publish / remove from catalog                       | No                                               | Yes   | Yes     |
| Approve / reject pending templates                         | No                                               | Yes   | Yes     |
| `/app/admin` user CRUD (Edge)                              | No                                               | No    | Yes     |
| Org UI                                                     | Only if `PUBLIC_SHOW_ORGS` and membership exists | Same  | Same    |

Sidebar: guests see Home + Public templates; auth-only items show as locked → `/login`. Staff links appear only for matching role.

---

## Feature flags (`src/lib/features.ts`)

| Flag                     | Effect                                                                                                      | Offline / guest                       |
| ------------------------ | ----------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `PUBLIC_SHOW_DLN`        | Shows DLN method tab + compare configs. Unset → hidden. Solver/Edge still accept `method: "dln"`.           | Same UI gate.                         |
| `PUBLIC_SHOW_ORGS`       | Sidebar org, task attach, org trash/feed, `/app/org`. Unset → redirect `/app`. Schema/RLS/seed orgs remain. | UI hidden regardless of connectivity. |
| `PUBLIC_DEV_QUICK_LOGIN` | Bottom quick-login bar under `/app`.                                                                        | Dev only.                             |

---

## Web vs Tauri

| Concern               | Web                                                            | Tauri                                                                                                                                      |
| --------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Entry `/`             | → `/app`                                                       | First run → `/onboarding`, then `/app`                                                                                                     |
| `/onboarding`         | Redirects away                                                 | Desktop wizard (guest vs login)                                                                                                            |
| Demo offline Auth     | **No** — `demo@` is online seed only                           | **Yes** — Auth first, then offline demo session for `demo@` + seed password¹⁰                                                              |
| Service worker        | Registered (PWA shell precache; never caches Supabase API)     | **Off** (`svelte.config.js` `serviceWorker.register` false when `TAURI_ENV_PLATFORM`)                                                      |
| Offline data          | IDB + guest `localStorage` + SW shell                          | IDB + guest `localStorage` + bundled public catalog for demo¹⁰ (no SW)                                                                     |
| Compute               | Default **local**; optional cloud Edge when signed-in + online | Same dual path; UI historically emphasizes local                                                                                           |
| Device sessions label | `platform: web`                                                | `platform: tauri`                                                                                                                          |
| Local data reset      | —                                                              | Settings «Сбросить локальные данные»: sign-out + clear IDB + `localStorage`/`sessionStorage` → `/` (onboarding). Keeps `appsettings.json`. |
| Adapter               | Static SPA / Vercel                                            | Static shell inside installer                                                                                                              |

---

## Supabase unavailable / paused / frozen

Detection: `navigator.onLine` **or** failed probe to `PUBLIC_SUPABASE_URL` (`connectivity.svelte.ts`). Header shows offline chip. Unknown probe (`apiReachable === null`) still **allows** network attempts.

| Layer                                                                                               | Behavior                                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Guest workspace                                                                                     | Unaffected (localStorage + local solver).                                                                                                                                 |
| Signed-in lists (home/tasks/templates/public catalog)                                               | Prefer last IndexedDB snapshot; banner + `ListRefreshBar`.                                                                                                                |
| Open task                                                                                           | Serve IDB cache if present; else load error + Retry. Dirty local edits kept; auto-sync on reconnect, or Retry. Never-synced local roots open from cache (no «not found»). |
| Create first solve                                                                                  | May create **dirty** local root (`createSolveNodeOfflineLocal`).                                                                                                          |
| Cloud solve / share / comments / admin / moderation / notifications / compare / graph / trash / org | Fail or empty until API returns.                                                                                                                                          |
| Auth (login, MFA, signup confirm)                                                                   | Fail until Auth is up. Existing local session can still open cached UI.                                                                                                   |
| Paused/frozen project                                                                               | Same as probe failure (`apiReachable === false`) once requests time out.                                                                                                  |

---

## Footnotes (verified quirks)

1. **Auth-bound surfaces** (login, MFA enroll/verify, session revoke, admin Edge) need a live Supabase Auth/API. A stale local session alone is not enough to complete those actions offline.

2. **List caches** (`offline-tasks.ts`, `offline-templates.ts`): populated from successful online fetches / opens. Cold offline with empty IDB → empty lists / `templatesCacheEmpty`, except demo offline Auth seeds the **public** catalog from the bundled snapshot when empty¹⁰. Task cache LRU max **20**, dirty preferred when trimming.

3. **`/app/create` offline:** `createSolveNode` can insert a dirty root into IDB. Sensitivity child insert after first solve still uses live `supabase.from('solve_nodes').insert` (and `getUser`) — kids may be missing until online Retry/re-solve paths catch up.

4. **Task offline soft-lock:** IDB task records store `shareState` (`hasActiveShare`, share URL/grants) from the last online refresh. Offline open uses the **local session** as `viewerId` (owner vs grantee matches online) and applies cached `shareState`. Records without `shareState` (legacy cache) **fail closed** to read-only until revalidated online. Share/comments still cannot sync until online.

5. **Template offline:** personal edit/save can mark dirty / `localOnly`; publish, withdraw, unpublish, moderation actions are disabled while `isAppOffline()`.

6. **What-if offline:** guest keeps full multi-generation state in localStorage. When the root save fails offline, `stageLocalSensitivity` keeps the pack as local kids (`created_at` null, cached dirty) so the table renders; online Retry saves the root, then re-inserts those kids as a new generation.

7. **Guest “create”:** blank new task clears guest and stays on `/app`; public template **Use** without session writes the guest slot (`saveGuestModel`) instead of `/app/create`.

8. **Compare:** `getLocalUser` on mount; unsigned users redirect to `/login` (same idea as `/app/graph`). Signed-in feature only.

9. **No hard `/app` auth layout:** pages self-gate (redirect / empty / `noSession`). Architecture note only — not an OPEN product bug.

10. **Demo offline Auth (Tauri):** `demo@example.com` is seeded (`seed:users`, fixed UUID `a0000000-0000-4000-8000-0000000000de`, role `user`, no org). Login tries real Auth first; on failure, matching email + default seed password starts a local demo session (`rap_demo_offline_auth`). `AppHeader` shows a warning badge («Офлайн-демо»); click retries online Auth (keeps IDB). After a real sign-in as `demo@example.com`, the same badge returns whenever `isAppOffline()` (click re-probes connectivity). Empty public-templates IDB is filled from the bundled catalog (Task 13 + seed examples). No onboarding promo. Web has no offline demo Auth.

11. **Offline compare / graph:** when `isAppOffline()`, compare loads node views + picker trees from the task IDB cache and stores saved comparisons under meta key `comparisons:{userId}`; graph builds lineage from cached roots/sensitivity children (fork sources may be absent). Applies to all signed-in users (web + Tauri), including the demo offline persona.

12. **Online task list merge:** `/app/tasks` and home recent do **not** paint the raw IDB list first when already online (avoids cache→cloud flash). After a successful cloud fetch, dirty IDB roots missing from the cloud snapshot stay in the list as `localOnly` + unsynced so the user can open them and Retry/save. Clean cache-only rows are not shown. Auto-sync: footnote 14.

13. **Comments offline UX:** `NodeComments` skips cloud/RPC loads when `isAppOffline()` (incl. demo offline). Network failures map to a muted empty hint (`commentsOfflineHint`); compose stays hidden. No local comment store.

14. **Offline write path + auto-sync (`src/lib/db/sync-task.ts`):** when `isAppOffline()` (or a cloud write fails with a network error / matches zero rows), task page edits (solve outcome, sensitivity pack, interactive scenario, rename, favorite, active generation) stay in the IDB task cache as dirty. Sensitivity pack rows are local kids (`created_at` null) so the mutation table renders without cloud. `pushTaskTree` upserts root (insert if never synced) + new/changed kids. `AppShell` runs `syncDirtyTasks(userId)` whenever the app flips online with a real session: cloud copy newer than the local edit → left dirty (conflict dialog on open); otherwise pushed and dirty cleared. Logout waits (≤8 s) for in-flight solve saves (`inflight-writes.ts`) and flushes dirty tasks while online, so a solve finished right before sign-out is not left «Не синхронизировано». `syncAll` (`sync-all.ts`) also pushes dirty/local-only personal templates and offline-created comparisons (`sync-meta.ts`), and runs on sign-in, startup/refresh, reconnect, tab focus, every 30 s while online, and logout. **Demo identity:** the offline demo persona uses the last real Auth id of demo@ (`rap_demo_real_user_id`), else the fixed seed UUID; on online sign-in `reconcileDemoIdentity` rekeys IDB owners (tasks, templates, comparisons) from the fixed/previous id to the real id (`rekey-owner.ts`) before sync.

---

## Related

- Navigation / entrypoints: [`AGENT_NAV.md`](AGENT_NAV.md)
- Schema / RLS / sharing soft-lock: [`DATA_MODEL.md`](DATA_MODEL.md)
- Open bugs / deferred backlog: [`OPEN.md`](OPEN.md)
- Shipped scope: [`ROADMAP.md`](ROADMAP.md)
