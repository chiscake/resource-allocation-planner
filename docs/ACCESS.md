# ACCESS — feature / route matrix

**English only.** Agent-facing map of who can use what, verified against layout/session/offline/guest/connectivity code (not aspirational product copy).

Sources checked: `AppShell` / `AppSidebar` / `AppHeader`, `local-session.ts`, `guest.ts`, `upload-guest.ts`, `connectivity.svelte.ts`, `online.ts`, `offline-*.ts`, `features.ts`, `platform.ts`, `api/solve.ts`, `venue.ts`, route pages under `src/routes/**` (excl. `/app/test*`).

---

## Columns

| Mode                  | Meaning                                                                                                                                                                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Guest**             | No login. Includes guest slot on `/app` (+ `/app/guest`), public catalog use → guest slot, and `/share/[token]`.                                                                                                                                             |
| **Signed-in online**  | Local Auth session present and Supabase reachable (`isAppOnline()`).                                                                                                                                                                                         |
| **Signed-in offline** | Local Auth session still in the client store (`getLocalUser` / `getSession`), but browser offline **or** Supabase probe failed (`isAppOffline()`). IndexedDB caches + local solver; dirty rows + manual **Retry** (no auto sync queue — see `docs/OPEN.md`). |
| **Demo**              | Future embedded offline demo user. **TBD** — empty for now.                                                                                                                                                                                                  |

### Cell legend

| Mark        | Meaning                                                     |
| ----------- | ----------------------------------------------------------- |
| **Yes**     | Intended and implemented for that mode.                     |
| **No**      | Not available / blocked / N/A.                              |
| **Partial** | Works with caveats — see footnotes.                         |
| **Login**   | UI reachable but empty / message / redirect; needs session. |
| **Staff**   | Requires `app_metadata.role` `admin` and/or `mod`.          |
| **Flag**    | Hidden unless the named `PUBLIC_*` flag is on.              |
| **TBD**     | Not designed yet (Demo column).                             |

There is **no** Kit `+layout` auth redirect for `/app/*`. Guests can hit most URLs; pages self-gate (redirect, empty list, or `noSession`).

---

## Routes

| Route / surface         | Guest                                                                                         | Signed-in online                                                                       | Signed-in offline                                                                                                | Demo |
| ----------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---- |
| `/`                     | Redirect → `/app` (web). Tauri: → `/onboarding` if first run, else `/app`.                    | Same.                                                                                  | Same (client redirect).                                                                                          | TBD  |
| `/onboarding`           | Tauri only; web → `/`. Guest / login CTAs.                                                    | Same.                                                                                  | Same.                                                                                                            | TBD  |
| `/login`                | Yes (login / register / MFA). Shows guest-upload hint when slot worth uploading.              | Yes (can re-auth).                                                                     | **Partial**¹ — Auth HTTP needed; local session may already exist.                                                | TBD  |
| `/app` home             | **Yes** — embedded `GuestWorkspace` (localStorage slot). Public-templates CTA + login upsell. | Yes — recent tasks (≤6) + recent templates; guest-upload retry banner if slot pending. | **Partial**² — recent from IDB task cache; recent templates cleared; refresh bar + offline hint.                 | TBD  |
| `/app/guest`            | Yes — same `GuestWorkspace` as home guest.                                                    | Same component (rarely linked).                                                        | Same (local-only).                                                                                               | TBD  |
| `/app/create`           | **Login** → `/login`.                                                                         | Yes — sessionStorage draft; DB / IDB on first solve.                                   | **Partial**³ — draft + local solve; root may land dirty in IDB; sensitivity kids need cloud insert.              | TBD  |
| `/app/tasks`            | **Login** — `noSession` empty.                                                                | Yes — owned roots.                                                                     | **Partial**² — IDB list (LRU ≤20) + dirty badges; manual refresh.                                                | TBD  |
| `/app/task/[id]`        | **No** useful access (needs Auth + RLS); may 404 / fail load.                                 | Yes — owner edit **or** soft-locked / grantee `SharedTaskViewer`.                      | **Partial**⁴ — cached tree + local solve + dirty + Retry; share/soft-lock from IDB; legacy cache fail-closes RO. | TBD  |
| `/app/templates`        | **Login** — `noSession`.                                                                      | Yes — personal templates.                                                              | **Partial**² — personal IDB cache; create blank → `localOnly` dirty; publish flows need online.                  | TBD  |
| `/app/templates/[id]`   | **Login** → `/login` if no session.                                                           | Yes — view/edit; staff review when pending.                                            | **Partial**⁵ — cached model; dirty save + Retry; publish/withdraw/moderate disabled offline.                     | TBD  |
| `/app/public-templates` | **Yes** — browse catalog; **Use** → guest slot on `/app`.                                     | Yes — use → `/app/create`; copy/edit; staff publish/remove.                            | **Partial**² — catalog from IDB public cache if previously fetched; mutations need online.                       | TBD  |
| `/app/moderation`       | No (staff nav hidden).                                                                        | **Staff** (`admin`\|`mod`) else → `/app`.                                              | **No** practical — `getUser` + live queue.                                                                       | TBD  |
| `/app/admin`            | No.                                                                                           | **Staff** `admin` only (else empty deny).                                              | **No** — Edge `admin-users` / Auth Admin.                                                                        | TBD  |
| `/app/org`              | Locked nav → login.                                                                           | **Flag** `PUBLIC_SHOW_ORGS` else → `/app`.                                             | **No** — live membership query.                                                                                  | TBD  |
| `/app/compare`          | **Login** → `/login` via `getLocalUser` (same pattern as graph).                              | Yes — ≤4 nodes, saved comparisons.                                                     | **No** — live `solve_nodes` / `comparisons` reads.                                                               | TBD  |
| `/app/graph`            | → `/login` via `getUser`.                                                                     | Yes — lineage canvas.                                                                  | **No** — live graph load.                                                                                        | TBD  |
| `/app/trash`            | Locked nav → login; page queries session user’s trash.                                        | Yes — soft-deleted roots (+ org trash when orgs flag).                                 | **No** — live soft-delete tables.                                                                                | TBD  |
| `/app/notifications`    | Bell always in chrome; inbox empty without session.                                           | Yes — poll 60s + focus.                                                                | **No** — live notifications.                                                                                     | TBD  |
| `/app/settings`         | Shows signed-out empty.                                                                       | Yes — profile, TOTP 2FA, device sessions revoke.                                       | **Partial**¹ — local session gates UI; MFA / revoke need Auth + Edge.                                            | TBD  |
| `/share/[token]`        | **Yes** — RO model/result/what-if via `get_shared_node`; comments **read-only** + login link. | Yes — same viewer; comments writable via share-token RPCs; no fork on public page.     | **No** — RPC requires Supabase.                                                                                  | TBD  |

`/app/test*` — scratch only; out of product matrix.

---

## In-task / workspace actions

Applies to guest slot (`GuestWorkspace`), `/app/create`, and `/app/task/[id]` owner-editable workspace unless noted.

| Action                                                  | Guest                                                               | Signed-in online                                                | Signed-in offline                                                                                                                | Demo |
| ------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ---- |
| Edit LP matrix                                          | Yes (localStorage)                                                  | Yes (unless soft-locked while shared)                           | Yes on cached owner task only when IDB says unlocked⁴                                                                            | TBD  |
| Solve **lp** / **ipm** / **ga** (local)                 | Yes (`solveLocal`)                                                  | Yes (default venue local)                                       | Yes                                                                                                                              | TBD  |
| Solve **dln**                                           | **Flag** UI `PUBLIC_SHOW_DLN`; engine still accepts `dln` if forced | Same                                                            | Same                                                                                                                             | TBD  |
| Cloud one-shot Edge solve                               | No (`showCloudSplit` off)                                           | Yes (create/task split button); fails → local fallback          | **No** — `resolveVenue` forces local when offline                                                                                | TBD  |
| Sensitivity / what-if pack                              | Yes (in guest `what_if_state`)                                      | Yes (child `solve_nodes`)                                       | **Partial**⁶ — local compute OK; persisting kids / active gen needs cloud writes (Retry covers root model/result more than kids) | TBD  |
| Interactive what-if row → table                         | Yes (guest memory)                                                  | Yes                                                             | **Partial**⁶                                                                                                                     | TBD  |
| Create task from interactive scenario                   | No (login hint)                                                     | Yes                                                             | Needs online create path                                                                                                         | TBD  |
| Stability / sensitivity **ranges** UI (RHS / cⱼ charts) | Yes when result present                                             | Yes                                                             | Yes (client-side from result)                                                                                                    | TBD  |
| CSV import / export model                               | Yes (`ModelCsvActions`)                                             | Yes when editable                                               | Yes when editable offline                                                                                                        | TBD  |
| Excel + PDF result export                               | Yes (`ResultExportActions`)                                         | Yes                                                             | Yes (client-side)                                                                                                                | TBD  |
| Share link / email-UUID grant                           | No                                                                  | Yes (owner `SharePanel`)                                        | **No** — cleared offline; needs live share tables                                                                                | TBD  |
| Soft-lock while shared                                  | N/A                                                                 | Yes — content updates blocked; RO viewer + fork from header     | **Partial**⁴ — IDB `shareState` honored; missing/legacy → fail-closed RO; viewer from local session                              | TBD  |
| Fork (“Создать копию”)                                  | No                                                                  | Yes (owner or grantee flows that expose fork)                   | **No** — insert new tree online                                                                                                  | TBD  |
| Comments                                                | No on guest workspace                                               | Yes on owned/unlocked task; RO when locked; share page as above | **No** — live comments / RPCs                                                                                                    | TBD  |
| Org attach / visibility                                 | No                                                                  | **Flag** `PUBLIC_SHOW_ORGS`                                     | **No**                                                                                                                           | TBD  |
| Favorite / rename / soft-delete                         | No                                                                  | Yes (owner; delete also when locked)                            | **Partial** — local UI may run; cloud write → dirty/Retry or fail                                                                | TBD  |
| Upload guest slot on login                              | After login (`uploadGuestIfAny`); home Retry if failed              | N/A                                                             | Needs online Auth + insert                                                                                                       | TBD  |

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

| Concern               | Web                                                            | Tauri                                                                                 |
| --------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Entry `/`             | → `/app`                                                       | First run → `/onboarding`, then `/app`                                                |
| `/onboarding`         | Redirects away                                                 | Desktop wizard (guest vs login)                                                       |
| Service worker        | Registered (PWA shell precache; never caches Supabase API)     | **Off** (`svelte.config.js` `serviceWorker.register` false when `TAURI_ENV_PLATFORM`) |
| Offline data          | IDB + guest `localStorage` + SW shell                          | IDB + guest `localStorage` (no SW)                                                    |
| Compute               | Default **local**; optional cloud Edge when signed-in + online | Same dual path; UI historically emphasizes local                                      |
| Device sessions label | `platform: web`                                                | `platform: tauri`                                                                     |
| Adapter               | Static SPA / Vercel                                            | Static shell inside installer                                                         |

---

## Supabase unavailable / paused / frozen

Detection: `navigator.onLine` **or** failed probe to `PUBLIC_SUPABASE_URL` (`connectivity.svelte.ts`). Header shows offline chip. Unknown probe (`apiReachable === null`) still **allows** network attempts.

| Layer                                                                                               | Behavior                                                                                                                            |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Guest workspace                                                                                     | Unaffected (localStorage + local solver).                                                                                           |
| Signed-in lists (home/tasks/templates/public catalog)                                               | Prefer last IndexedDB snapshot; banner + `ListRefreshBar`.                                                                          |
| Open task                                                                                           | Serve IDB cache if present; else load error + Retry. Dirty local edits kept; Retry pushes when back online. **No** auto-sync queue. |
| Create first solve                                                                                  | May create **dirty** local root (`createSolveNodeOfflineLocal`).                                                                    |
| Cloud solve / share / comments / admin / moderation / notifications / compare / graph / trash / org | Fail or empty until API returns.                                                                                                    |
| Auth (login, MFA, signup confirm)                                                                   | Fail until Auth is up. Existing local session can still open cached UI.                                                             |
| Paused/frozen project                                                                               | Same as probe failure (`apiReachable === false`) once requests time out.                                                            |

---

## Footnotes (verified quirks)

1. **Auth-bound surfaces** (login, MFA enroll/verify, session revoke, admin Edge) need a live Supabase Auth/API. A stale local session alone is not enough to complete those actions offline.

2. **List caches** (`offline-tasks.ts`, `offline-templates.ts`): populated from successful online fetches / opens. Cold offline with empty IDB → empty lists / `templatesCacheEmpty`. Task cache LRU max **20**, dirty preferred when trimming.

3. **`/app/create` offline:** `createSolveNode` can insert a dirty root into IDB. Sensitivity child insert after first solve still uses live `supabase.from('solve_nodes').insert` (and `getUser`) — kids may be missing until online Retry/re-solve paths catch up.

4. **Task offline soft-lock:** IDB task records store `shareState` (`hasActiveShare`, share URL/grants) from the last online refresh. Offline open uses the **local session** as `viewerId` (owner vs grantee matches online) and applies cached `shareState`. Records without `shareState` (legacy cache) **fail closed** to read-only until revalidated online. Share/comments still cannot sync until online.

5. **Template offline:** personal edit/save can mark dirty / `localOnly`; publish, withdraw, unpublish, moderation actions are disabled while `isAppOffline()`.

6. **What-if offline:** guest keeps full multi-generation state in localStorage. Signed-in task what-if persistence is cloud-shaped; root model/result get dirty+Retry more reliably than sensitivity child trees.

7. **Guest “create”:** blank new task clears guest and stays on `/app`; public template **Use** without session writes the guest slot (`saveGuestModel`) instead of `/app/create`.

8. **Compare:** `getLocalUser` on mount; unsigned users redirect to `/login` (same idea as `/app/graph`). Signed-in feature only.

9. **No hard `/app` auth layout:** pages self-gate (redirect / empty / `noSession`). Architecture note only — not an OPEN product bug.

10. **Demo column:** reserved for a future embedded offline demo persona; do not invent behavior here.

---

## Related

- Navigation / entrypoints: [`AGENT_NAV.md`](AGENT_NAV.md)
- Schema / RLS / sharing soft-lock: [`DATA_MODEL.md`](DATA_MODEL.md)
- Open bugs / deferred backlog: [`OPEN.md`](OPEN.md)
- Shipped scope: [`ROADMAP.md`](ROADMAP.md)
