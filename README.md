# Планировщик распределения ресурсов

[![CI](https://github.com/chiscake/resource-allocation-planner/actions/workflows/ci.yml/badge.svg)](https://github.com/chiscake/resource-allocation-planner/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/chiscake/resource-allocation-planner)](https://github.com/chiscake/resource-allocation-planner/releases/tag/v1.0.0)
[![License: ISC](https://img.shields.io/badge/License-ISC-blue.svg)](./LICENSE)

Клиент-серверное приложение для задач линейного распределения ресурсов (ЛП): шаблоны, дерево узлов `solve_nodes` (глубина ≤ 1), what-if, сравнение, общий доступ по ссылке и десктопная оболочка на Tauri.

![Домашний экран](docs/deliverables/images/app_home.png)

## Возможности

- **Методы решения:** симплекс (LP), метод внутренней точки (IPM), генетический алгоритм (GA); локально и через Supabase Edge. DLN ([arXiv:2310.02535](https://arxiv.org/abs/2310.02535)) реализован в API, вкладка UI скрыта флагом `PUBLIC_SHOW_DLN` (см. [`docs/OPEN.md`](docs/OPEN.md)).
- **Модель:** матрица A, b, c с единицами измерения; импорт/экспорт CSV; округление плана в UI.
- **Задачи:** корневой узел + дочерние what-if; сравнение до 4 узлов; геометрия ОДР (2D/3D/4D).
- **Данные:** шаблоны (личные / публичный каталог / модерация), корзина, уведомления, ссылки с токеном.
- **Доступ:** гость (локальный слот → выгрузка при входе), сессия online/offline, TOTP 2FA, роли `admin` / `mod` / `user`. Организации в схеме есть, UI скрыт `PUBLIC_SHOW_ORGS`.
- **Экспорт результатов:** Excel и PDF (план, ресурсы, what-if).
- **Платформы:** веб (Vercel, static SPA) и десктоп (Tauri 2: Windows NSIS/portable, Linux deb/AppImage).

Подробный статус — [`docs/ROADMAP.md`](docs/ROADMAP.md). Матрица «кто что может» — [`docs/ACCESS.md`](docs/ACCESS.md).

## Скачать и открыть

- **Десктоп v1.0.0:** [GitHub Releases](https://github.com/chiscake/resource-allocation-planner/releases/tag/v1.0.0) (Windows setup/portable, Linux `.deb` / `.AppImage`).
- **Веб:** https://resource-allocation-planner-taupe.vercel.app

## Быстрый старт (разработка)

Нужны: Node.js LTS, [pnpm](https://pnpm.io/), [Supabase CLI](https://supabase.com/docs/guides/cli), Docker (для локального Postgres/Auth).

```bash
pnpm install
cp .env.example .env.local   # заполнить PUBLIC_* и ключи для seed
pnpm db:reset                # start + db reset + seed:users + Edge serve
pnpm dev                     # http://127.0.0.1:5400 (HMR 5401)
```

Десктоп (опционально): скопируйте env в `.env.tauri`, затем `pnpm tauri:dev`. Сборка установщиков: `pnpm tauri:build` (артефакты в `/publish/`, в git не коммитятся).

Канон env: `PUBLIC_SUPABASE_URL` + `PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Секреты и `.env*` не коммитить — только `.env.example`.

## Архитектура

```mermaid
flowchart LR
  subgraph clients [Клиенты]
    Web[SvelteKit SPA<br/>adapter-static]
    Desktop[Tauri 2 shell]
  end
  subgraph supabase [Supabase]
    Auth[Auth + MFA]
    DB[(Postgres + RLS)]
    Edge[Edge Functions<br/>solve / run_mutations]
  end
  Web --> Auth
  Desktop --> Auth
  Web --> DB
  Desktop --> DB
  Web --> Edge
  Desktop --> Edge
  Edge --> DB
  Web -. локальный солвер .-> LocalSolver[src/lib/solver]
  Desktop -. локальный солвер .-> LocalSolver
```

- UI: SvelteKit 2 + Svelte 5 + Tailwind 4 (токены Cartesia — [`docs/DESIGN.md`](docs/DESIGN.md)).
- Контракт солвера общий для клиента и Edge (`solve` → статусы `done` | `rejected_too_large` | `accepted`, затем `run_mutations`).
- Доменная схема и RLS: [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md).

## Доступ (ACCESS)

Кратко: гость, вход online, вход offline и демо-персона Tauri (`demo@…`) имеют разный набор маршрутов и действий. Полная таблица по маршрутам и оговоркам — **[`docs/ACCESS.md`](docs/ACCESS.md)**. Флаги UI (`PUBLIC_SHOW_DLN`, `PUBLIC_SHOW_ORGS`) описаны в `.env.example` и `docs/OPEN.md`.

## Разработка

| Команда            | Назначение                                       |
| ------------------ | ------------------------------------------------ |
| `pnpm dev`         | Vite на порту **5400**                           |
| `pnpm check`       | `svelte-check`                                   |
| `pnpm test`        | Vitest (`src/**/*.test.ts`)                      |
| `pnpm format`      | Prettier                                         |
| `pnpm preflight`   | Секреты + format + check + test (перед коммитом) |
| `pnpm db:reset`    | Локальный бэкенд one-shot                        |
| `pnpm db:fn:serve` | Только Edge Functions                            |
| `pnpm tauri:dev`   | Десктоп-оболочка                                 |

Карта путей и entrypoints: [`docs/AGENT_NAV.md`](docs/AGENT_NAV.md). Правила агентов / `schema_version`: [`AGENTS.md`](AGENTS.md) (версию схемы **не** поднимать без явного решения).

## Коммиты и выкладка

Процедура Git → PR в `dev` → Vercel Production (ветка `dev`) → опционально promote/`main` и тег `v*` для Release: **[`docs/COMMIT_WORKFLOW.md`](docs/COMMIT_WORKFLOW.md)**.

CI: `.github/workflows/ci.yml` (PR/`dev`). Релиз установщиков: `release.yml` по тегу `v*`.

## Документация

| Файл                                                         | Содержание                                                             |
| ------------------------------------------------------------ | ---------------------------------------------------------------------- |
| [`AGENTS.md`](AGENTS.md)                                     | Правила для агентов, миграции, UI copy                                 |
| [`docs/ROADMAP.md`](docs/ROADMAP.md)                         | Поставка / scope                                                       |
| [`docs/OPEN.md`](docs/OPEN.md)                               | Открытые баги и отложенное                                             |
| [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md)                   | Схема, RLS, ownership                                                  |
| [`docs/ACCESS.md`](docs/ACCESS.md)                           | Матрица доступа                                                        |
| [`docs/DESIGN.md`](docs/DESIGN.md)                           | Визуальная система                                                     |
| [`docs/COMMIT_WORKFLOW.md`](docs/COMMIT_WORKFLOW.md)         | Коммиты / облако                                                       |
| [`docs/AGENT_NAV.md`](docs/AGENT_NAV.md)                     | Навигация по репозиторию                                               |
| [`docs/course/`](docs/course/)                               | Задание и формальные требования КП                                     |
| [`docs/uml/`](docs/uml/)                                     | UML (deployment, use-case, sequence, classes)                          |
| [`docs/deliverables/ОПР.КП.md`](docs/deliverables/ОПР.КП.md) | Текст пояснительной записки КП + рисунки в `docs/deliverables/images/` |

Остальные файлы в `docs/deliverables/` (docx / pdf / xlsx / …) в git **не** входят — только `ОПР.КП.md` и каталог `images/`.

## Лицензия

[ISC](./LICENSE) © 2026 Oleshkevich Kirill.
