# OPEN — resource-allocation-planner

**English.** Open product gaps, in-product bugs, and deferred backlog. Shipped scope stays in [`ROADMAP.md`](ROADMAP.md). Schema: [`DATA_MODEL.md`](DATA_MODEL.md).

---

## Hidden / incomplete product

### Organizations

**Present:** `organizations` / `organization_members` schema + RLS; route `/app/org`; `OrgAttachPanel` and related chrome (sidebar, org trash / feed).

**Hidden:** UI gated by `PUBLIC_SHOW_ORGS` in `src/lib/features.ts` (default off / unset). Schema, RLS, and seed orgs stay live regardless of the flag.

**Enable:** set `PUBLIC_SHOW_ORGS=true` (or `1` / `yes` / `on`) in the Vite env (see `.env.example`). UI-only — DB columns and RLS do not change.

**Still missing for a productized org surface:**

- Admin org CRUD
- Invitations
- Org role `org_mod`
- Notification type `org_invite`
- `org_owner` restore from org-trash (canon restore remains task owner → forced `private`)
- Richer audit UI filters (app-`admin` / `org_owner`)

### DLN (4th method)

**Paper:** arXiv [2310.02535](https://arxiv.org/abs/2310.02535).

**Present:** implementation under `src/lib/solver/methods/dln` (native + Edge mirror), presets, solver registration. API accepts `method: "dln"`.

**Hidden:** method tabs / compare configs gated by `PUBLIC_SHOW_DLN` (default off). Solve endpoints still accept `dln` when the flag is off.

**Enable:** set `PUBLIC_SHOW_DLN=true` (or `1` / `yes` / `on`) in the Vite env (see `.env.example`).

**Limits:**

- Native engine only
- Needs RHS > 0 and A ≥ 0 (else `dln_unsupported_*` reasons)
- Duals come from LP
- AGENTS.md requires unit tests for solver methods — dedicated DLN coverage remains a gap (see Deferred backlog)

### Method-compare scene overlay

**Present:** table + metrics in `MethodComparisonPanel` on `/app/task/[id]` («Сравнение методов»). Overlay code kept: `SHOW_COMPARE_SCENE_OVERLAY` + `GeometryPanel` (`method="lp"`, `lp:native` trace) + Z chips. GA «Подробнее» still shows `GaStepsPanel` (fitness chart + population table); its `GeometryPanel` is gated via `showGeometry={SHOW_COMPARE_SCENE_OVERLAY}`.

**Hidden:** scene UI gated off (`SHOW_COMPARE_SCENE_OVERLAY = false` in `MethodComparisonPanel.svelte`). Checkbox «Решения на сцене», LP overlay canvas, and GA geometry scene in compare details are not shown. Main result-panel GA geometry (`SolveResultPanel`) is unchanged.

**Why / gap:** overlay currently draws only the LP-native trajectory, not multi-method solution markers on one scene. Re-enable the flag when that productization lands (or replace with a true multi-method overlay).

---

## Bugs to fix in-product

### Stale local overwrite vs newer cloud (tasks)

**Symptom / risk:** Device A and Device B both hold a task last synced at T0. Web (A) edits and saves at T1. Desktop (B) still shows the T0 snapshot, the user edits that stale copy and saves at T2. A blind save can overwrite the newer cloud version without warning.

**Desired fix:** Before persisting a dirty/local save to the cloud, probe `updated_at` (or etag) for the row. If cloud `updated_at` is newer than the local baseline the editor started from, show a conflict UI with **local vs cloud** timestamps (and enough context to choose keep-local / take-cloud / merge later). Same idea may apply to personal templates once they support multi-device dirty saves.

**Related:** A conflict modal already exists for some dirty-cache vs server-load cases on `/app/task/[id]`; this issue is specifically **save-time** comparison against a fresher cloud revision when the local client never reloaded.

---

## Deferred backlog

Single backlog of work **not** required for current shipped scope. Prefer editing this file over scattering new “later” bullets across ROADMAP / DATA_MODEL.

### Notifications (delivery)

| Phase     | Mechanism                                                                                      |
| --------- | ---------------------------------------------------------------------------------------------- |
| **Now**   | Client **poll** of `notifications` every **60s** (plus refresh on navigate / focus — optional) |
| **Later** | Supabase **Realtime** on `notifications` (replace or supplement poll)                          |

- [ ] Realtime subscription for inbox / unread badge

### Auth & accounts

- [ ] OAuth / social login
- [ ] Device sessions: OS grouping UI, richer device names, per-group revoke, denser heartbeat
- [ ] Invite-code productization beyond seed / Dashboard create (if needed)

### Roles & public catalog

- [ ] Org role **`org_mod`**
- [ ] Notification type **`org_invite`**
- [ ] Richer audit UI filters (app-`admin` / `org_owner`)

### Data model & sharing extras

- [ ] Live template ↔ node link (today: snapshot only)
- [ ] `source_id` on templates (explicitly rejected for current scope)
- [ ] `batch_id` for grouped what-if / runs
- [ ] Fork / unshare: copy **all** what-if generations + base snapshots (today: latest live gen only)
- [ ] Offline sync coverage beyond tasks, templates and comparisons: fork/share/org writes, offline deletes, per-field merge (today: `syncDirtyTasks` auto-push for owned task trees + conflict dialog on open; see `sync-task.ts` / ACCESS footnote 14)
- [ ] Share **sensitivity-child** nodes (today: root + children fork as decided; no child-only share productization)
- [ ] `jsonb` payloads on `audit_events` (today: typed columns only)
- [ ] Full write-ACL beyond hide / soft-delete rules already fixed
- [ ] Org-trash restore UX by `org_owner` (canon restore = task owner → forced `private`)

### Solver / compute

- [ ] SSE / WebSocket streaming for what-if progress (today: `solve` then `run_mutations`)
- [ ] Heavy async job worker (`accepted` / queue) beyond reject gates
- [ ] Richer **4D** LP geometry UX beyond the shipped `GeometryPanel` (already: 2D/3D exact views, 3D section of 4D, `project4d` + angle gizmo / Shift-orbit). Open: productize more of the scratch explorer in `.tmp/LP4DVisualizer.jsx` (standalone React polytope lab — denser 4D controls / vertex exploration) into the Svelte panel; not a second viz stack.
- [ ] Sensitivity **tornado** chart (ranked ΔZ impact across parameters). ΔZ curves (`WhatIfDeltaZChart`) and parametric resource chart (`ResourceParametricChart`) already ship.

### schema_version / migrations policy

- [ ] Lift AGENTS “no bump / no backward-compat” rule when user asks
- [ ] Dual readers / compat migrations for old `model` shapes

### Demo / offline (draft — pending human verify)

- [x] **Demo mode** — Tauri offline Auth for `demo@example.com` + bundled public templates + AppHeader offline-demo badge/retry; seed + DevQuickLogin; ACCESS Demo column filled. Verified by developer.
- [ ] **Offline compare / graph** for all signed-in users (IDB views + local saved comparisons; lineage from cached trees). ACCESS footnote 11. Do not tick until verified.

### Product / UX polish

- [ ] Cross-server data migration / export when changing Tauri runtime Supabase URL (today: sign-out + clear offline IDB; cloud data on the old server is left intact)
- [ ] Re-enable organizations UI (`PUBLIC_SHOW_ORGS=true`) once org flows are productized (admin org CRUD, invites)
- [ ] Excel (`.xlsx`) model import — today CSV only
- [ ] Locales beyond **ru** (i18n layout exists; more locales later)
- [ ] Full Cartesia application to every screen (spec: `DESIGN.md`; apply incrementally)
- [ ] Billing / quotas
- [ ] Compare UI polish for many ids (compare already supports up to **4** tasks via `?ids=`)

### Course / agent scope (do not do unless asked)

- [ ] Course report / PDF / presentation authored by agents
- [ ] Fine-grained Cursor hooks beyond current `.cursor/rules` (optional later)

### Shipping / CI gaps

- [ ] Move Vercel **Production** from branch `dev` to `main` (per [`COMMIT_WORKFLOW.md`](COMMIT_WORKFLOW.md); today Production tracks `dev` — manual Dashboard step for Kirill)
- [x] Desktop installer artifact in CI (`.github/workflows/desktop-build.yml` + tag `release.yml`; local `pnpm tauri:build` remains Windows-oriented)
- [ ] Edge ≡ local golden parity tests (deferred; local Vitest only for now)
- [ ] Dedicated **DLN** unit tests (AGENTS.md method-test rule)
- [ ] Extra ports in 5402–5409 for a second Vite profile if needed

### Done (short)

- Public self-signup; TOTP 2FA; active device sessions list
- App role / flow `mod` + public catalog moderation
- Guest login upload: persist what-if generation history → cloud
- Evolutionary / GA solver as a real method (presets, traces, compare)
- Vercel hosted web profile (Production on `dev` today)
- Offline IDB persists share / soft-lock metadata; legacy cache fail-closes to RO (ACCESS footnote 4)
- `/app/compare` gates unsigned users via local session → `/login` (ACCESS footnote 8)

### How to use

1. When work is deferred → **add a checkbox here**.
2. Keep one-line pointers in `ROADMAP.md` / `DATA_MODEL.md` (“see OPEN.md”), do not fork the list.
3. Moving an item into shipped scope → tick/remove here and update ROADMAP.
