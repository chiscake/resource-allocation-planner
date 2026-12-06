# ROADMAP — resource-allocation-planner

Course project: client-server **Resource Allocation Planner** (UI: «Планировщик распределения ресурсов»).

**Canon for shipped status / scope.** Schema: [`DATA_MODEL.md`](DATA_MODEL.md). Agent rules: [`../AGENTS.md`](../AGENTS.md). Map: [`AGENT_NAV.md`](AGENT_NAV.md). Open / deferred: [`OPEN.md`](OPEN.md).

**Ports:** Vite **5400**, HMR **5401** (block 5400–5409 reserved).

**Production (web):** https://resource-allocation-planner-taupe.vercel.app · Vercel Production tracks branch **`dev`**.

---

## Shipped (current)

- SvelteKit + pnpm + Tauri shell; static adapter; Cartesia tokens in `src/app.css`.
- Auth (public email signup; local autoconfirm, cloud email confirm); guest local slot → upload on login; draft create → persist on first solve.
- Domain DB + RLS shelves `000`–`080` (incl. template uses, share notify RPC, `pg_cron` purge).
- Solver: LP (simplex) + IPM + GA + DLN locally and on Edge; what-if children; plan rounding UI; venue cloud/local.
- Product surfaces: home, tasks, task editor, templates / public catalog (+ mod queue), compare, trash, notifications (poll 60s), admin, share-by-token.
- App roles: `admin` \| `mod` \| `user`; public catalog publish workflow (`publish_status` pending → approved).
- Data I/O: CSV model import (tableau layout, `;`/`,`, units) + model CSV download/template; Excel / PDF result export (plan, resources, what-if).
- Units of measure: editable units row/column in the LP matrix; shown in results and exports.
- UI flags (`src/lib/features.ts`): `PUBLIC_SHOW_DLN`, `PUBLIC_SHOW_ORGS` — both off by default; organizations remain in schema/RLS but are hidden in the UI.
- UI kit under `src/lib/components/ui/` + model controls (`LpModelMatrix`, `PlanSolveControls`, `SolveResultPanel`).
- Preflight gates + Cursor hooks for cloud mutate; seed via `pnpm seed:users` / `seed:users:cloud`.
- Geometry panel (2D/3D/4D projections) for LP results.

**Pre-prod compatibility:** while the `schema_version` rule lives at the top of `AGENTS.md`, breaking changes → `db reset` (no dual readers).

Open bugs, gated surfaces (orgs / DLN), and deferred backlog: **[`OPEN.md`](OPEN.md)**.

---

## Tree (as built)

Keep in sync with `docs/AGENT_NAV.md` when this drifts.

```
resource-allocation-planner/
├── AGENTS.md
├── package.json                 # pnpm: dev, check, test, preflight*, db:*, seed:*, tauri:*
├── scripts/preflight.mjs
├── scripts/seed-users.mjs
├── src/
│   ├── app.css                  # Tailwind v4 + Cartesia @theme
│   ├── lib/
│   │   ├── domain/
│   │   ├── solver/              # contract/registry + methods × engine (+ tests)
│   │   ├── display/             # roundPlan / roundPref (UI post-process)
│   │   ├── api/                 # Edge transport
│   │   ├── db/                  # supabase, guest, soft-delete, drafts, …
│   │   ├── components/          # chrome/, model/, ui/, …
│   │   ├── i18n/                # ru
│   │   ├── io/                  # CSV import, Excel/PDF export
│   │   └── …
│   └── routes/
│       ├── +page.svelte         # marketing + guest CTA
│       ├── login/, onboarding/, share/[token]/
│       └── app/                 # authenticated shell
│           ├── create/, tasks/, task/[id]/
│           ├── templates/, public-templates/
│           ├── compare/, trash/, org/ (flagged), notifications/, moderation/, admin/
├── supabase/
│   ├── migrations/000…080
│   ├── functions/               # solve, run_mutations, admin-create-user, admin-users
│   └── seed.sql                 # noop; users via seed:users
├── src-tauri/
├── LICENSE / README.md          # ISC + RU overview
└── docs/                        # ROADMAP, OPEN, AGENT_NAV, DATA_MODEL, DESIGN, COMMIT_WORKFLOW, ACCESS, course/, uml/, deliverables/ (ОПР.КП.md + images)
```

Local backend one-shot: **`pnpm db:reset`**.

---

## Phase history (done)

Abbreviated; do not treat as a build queue.

| Phase                       | Outcome                                                                         |
| --------------------------- | ------------------------------------------------------------------------------- |
| **P0** Scaffold & contracts | Kit + ports + types + migration shelves + dual adapter path                     |
| **P1** Domain DB + auth     | RLS/org/domain; seed users; guest upload; signup_seed                           |
| **P2** Solver MVP           | Edge + local solve/mutations; what-if; Task 13 local tests                      |
| **P3** Product surfaces     | Home/lists, org/share/fork, notifications poll, admin, compare                  |
| **P4** Ship                 | UI kit + purge cron + Vercel web; GA/IPM beyond placeholders; Tauri build local |

---

## References

| Doc                                                | Role                           |
| -------------------------------------------------- | ------------------------------ |
| [`DATA_MODEL.md`](DATA_MODEL.md)                   | Schema canon                   |
| [`OPEN.md`](OPEN.md)                               | Open bugs / gated / backlog    |
| [`AGENT_NAV.md`](AGENT_NAV.md)                     | Paths / entrypoints            |
| [`COMMIT_WORKFLOW.md`](COMMIT_WORKFLOW.md)         | Git / Vercel / Supabase ship   |
| [`DESIGN.md`](DESIGN.md)                           | Cartesia visual tokens         |
| [`course/assignment.md`](course/assignment.md)     | Task 13                        |
| [`course/requirements.md`](course/requirements.md) | Course deliverables            |
| `Labs/ИБМЗКИ/lab1`                                 | Admin Edge pattern (read-only) |
