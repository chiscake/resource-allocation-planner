# Модель данных

Источник: согласованная схема (исторически grill R0–R5d). Не DDL-миграция. Статус продукта: [`ROADMAP.md`](ROADMAP.md); жёсткие правила: [`../AGENTS.md`](../AGENTS.md). Открытые пробелы / backlog: [`OPEN.md`](OPEN.md).

**Флаги UI:** организации и метод DLN живут в схеме / солвере; UI по умолчанию скрыт (`PUBLIC_SHOW_ORGS`, `PUBLIC_SHOW_DLN`) — см. [`OPEN.md`](OPEN.md).

---

## Термины ролей (закреплено)

| Термин          | Где                     | Смысл                                                                  |
| --------------- | ----------------------- | ---------------------------------------------------------------------- |
| **`admin`**     | уровень **приложения**  | Пользователи платформы, системные шаблоны, каталог + модерация         |
| **`mod`**       | уровень **приложения**  | Публичный каталог шаблонов + очередь модерации (без create-user)       |
| **`org_owner`** | уровень **организации** | Привилегии org (корзина org, hide чужих публичных задач, audit org, …) |
| **`member`**    | организация             | Обычный участник                                                       |
| **`org_mod`**   | later                   | Модератор внутри org                                                   |

В MVP в `profiles.role` / JWT `app_metadata.role`: **`admin` \| `mod` \| `user`**.  
В MVP в `organization_members.role`: **`org_owner` \| `member`**. Отдельной org-роли `admin` нет (`org_owner` закрывает этот контур).  
App-`admin` ≠ `org_owner`. App-`mod` делит с admin управление публичным каталогом.

---

## Принципы

- `model` jsonb + обязательный **`schema_version`**.
- При create из шаблона в `model` копируется **`what_if_defaults`** ← `templates.what_if` (без живой связи).
- Дерево `solve_nodes`, depth ≤ 1.
- Soft-delete + корзина **30 дней** → hard purge **`pg_cron`**.
- `comparisons` — hard delete only.
- Create расчёта всегда **личный** (`org_id` null) → явное «В организацию».
- **`what_if` → UI defaults → `mutation`** на child (см. ниже).

### `what_if` ↔ `mutation`

1. Template: `what_if`.
2. Create корня → `model.what_if_defaults` = копия.
3. UI sensitivity читает defaults, юзер правит %.
4. Per generation: child `kind=what_if_base` (снимок исходных `model`/`result`/`solver_meta`) + children `kind=sensitivity` (`mutation` + model после apply), общий `what_if_generation`.
5. Корень: `active_what_if_generation` — какой шаг «Текущий» (`null` = нет активного пака). Виртуальный empty «Текущий» в пейджере — только после solve с включённым sensitivity, когда пака на этом шаге ещё нет (не после clear / правки модели / solve без sensitivity).
6. Re-run with sensitivity: soft-delete live `sensitivity` + `what_if_base`, новый gen, `active` → новый.
7. Restore из «Прошлый»: корень ← base-снимок; undelete kids+base выбранного gen; soft-delete прочих live; `active` → этот gen.
8. Interactive explorer (UI tab): one `Mutation` + `solve`; **«В таблицу»** appends a `sensitivity` child to the **active** gen, or creates gen 1 (`what_if_base` + one child) when `active` was null. Duplicates by `kind+target+delta` rejected. Past steps: interactive write disabled.

### AGENTS / `schema_version`

Пока в AGENTS правило «не бампить / без compat» — breaking → **`db reset`**, версию не бампить.

### AGENTS / миграции Supabase

Файлы: **`NNN_name.sql`** (3 цифры). Крупные полки с **шагом 10**; внутри полки `011`, `012`, … Шкала полок — в ROADMAP / AGENTS.

---

## Организации

Схема и RLS на месте; продуктовый UI за `PUBLIC_SHOW_ORGS` (см. [`OPEN.md`](OPEN.md)).

### `organizations` / `organization_members`

| `organization_members.role` | MVP   |
| --------------------------- | ----- |
| `org_owner`                 | Да    |
| `member`                    | Да    |
| `org_mod`                   | Later |

### Привязка и видимость (`org_id` + `org_visibility`)

| `org_id` | `org_visibility` | Смысл                                                                            |
| -------- | ---------------- | -------------------------------------------------------------------------------- |
| `NULL`   | `NULL`           | Чисто личная задача                                                              |
| set      | `private`        | В контексте org, **видит только `owner_id` узла** (и не org_owner чужие private) |
| set      | `org`            | Публично **внутри** организации (все members)                                    |

**UI списки:** личные · мои org-`private` · org-`org` (общая лента).

**«В организацию»:** кнопка + **чекбокс** «сделать публичным внутри организации»:

- чекбокс off → `org_id` + `org_visibility=private`
- чекбокс on → `org_id` + `org_visibility=org`

**Уже в организации (владелец задачи):** кнопки **скрыть / показать** (`private` ↔ `org`).

**`org_owner`:** может **только скрыть** чужую задачу с `org_visibility=org` → `private`.  
**Не может** принудительно показать (`private` → `org`) чужую задачу.

Children **наследуют** `org_id` + `org_visibility` родителя; при смене у корня — каскад на детей.

### Soft-delete публичных org-задач (`org_visibility=org`)

- Soft-delete по-прежнему возможен (кто именно — node `owner_id` или `org_owner`, см. корзины).
- Если удаляет **`org_owner`** (не владелец узла) → notification владельцу задачи, тип **`org_owner_hidden_node`**: «Владелец организации удалил ваш сценарий».
- Владелец задачи может **восстановить** из своей корзины → узел жив, но **`org_visibility` принудительно `private`**.

### Корзины (раздельные)

| Корзина        | Содержимое                                                                                                            |
| -------------- | --------------------------------------------------------------------------------------------------------------------- |
| **User trash** | Soft-deleted узлы, где `owner_id = me` (в т.ч. удалённые org_owner’ом — с **меткой** «удалено организацией» / аналог) |
| **Org trash**  | Soft-deleted узлы этой org, видимые **`org_owner`**                                                                   |

Восстановление пользователем — по п. выше (после restore от org-delete → всегда `private`).  
Детали restore из org trash самим `org_owner` — только если понадобится позже; канон restore владельцем задачи описан.

### RLS (solve_nodes, чтение)

```text
owner_id = auth.uid()                                    -- свои, в т.ч. private
OR (org_id IN membership AND org_visibility = 'org')     -- общая лента
-- org_owner НЕ видит чужие org_visibility=private
```

Write/delete: владелец узла; `org_owner` — hide чужих public + soft-delete (с notify); не unhide чужих.

---

## `templates`

Без `source_id`. `system_kind`: `signup_seed` \| `public_repo` \| null.  
`publish_status`: `null` \| `pending` \| `approved`.

| Состояние     | `system_kind` | `publish_status` | Кто видит в каталоге |
| ------------- | ------------- | ---------------- | -------------------- |
| Личный        | `null`        | `null`           | —                    |
| Заявка        | `null`        | `pending`        | очередь admin/mod    |
| В каталоге    | `public_repo` | `approved`       | все (+ anon)         |
| `signup_seed` | `signup_seed` | `null`           | seed / admin         |

Переходы (RPC): `request_template_publish` → pending; `withdraw` / reject → личный; `moderate … approve` / `publish_template_direct` → каталог; `unpublish_template` (user-owned) → личный. Platform (`owner_id` null) из каталога — soft-delete admin/mod.  
Правка model: личный и pending; approved — сначала unpublish.  
App-`admin` и app-`mod` управляют каталогом. `owner_id` / `org_id` для user/org копий.

### `template_uses`

Per-user last use of a **`public_repo`** template (home «Последние шаблоны»).

| Поле                      | Смысл                                            |
| ------------------------- | ------------------------------------------------ |
| `user_id` + `template_id` | PK; CASCADE on user/template delete              |
| `last_used_at`            | upsert on «Использовать» (даже до первого solve) |

Личные шаблоны в миксе на главной — по `templates.updated_at` / optional use; public — только через эту таблицу.

---

## `solve_nodes`

Поля: `owner_id`, `org_id`, `org_visibility`, `parent_id`, `kind`, `title`, `model` (+ `schema_version`, `what_if_defaults`), `mutation`, `result`, `solver_meta`, `what_if_generation`, `active_what_if_generation` (корень), `is_favorite`, timestamps, `deleted_at`, плюс provenance форка (на **новом** корне): `forked_from_id`, `fork_kind` (`task` \| `mutation`), `fork_source_title`, `fork_source_z`.

`kind` (app): `root` \| `sensitivity` \| `what_if_base` (и зарезервированный в доках `revision` — пока не пишется).

**CHECK:** `is_favorite = false OR parent_id IS NULL`.  
**CHECK (логика):** `org_id IS NULL ⇒ org_visibility IS NULL`; `org_id IS NOT NULL ⇒ org_visibility IN ('private','org')`.  
**CHECK:** `forked_from_id IS NULL ⇔ fork_kind IS NULL`; `fork_kind IN ('task','mutation')` когда задан. `ON DELETE SET NULL` для `forked_from_id`.

**Lineage graph (`/app/graph`):** live-корни + их live `sensitivity`; рёбра `parent` и `fork`. Soft-deleted корень **не** рисуется как кластер (дети тоже скрыты). Серый узел — только недоступный / удалённый **источник форка** (снимок `fork_source_*` или fetched deleted). `what_if_base` на холсте не рисуется.

Допустимый update: title, favorite, org attach/visibility, soft-delete — не перепись model/result корня.  
**Title** можно менять и после расчёта (UI: inline rename).

---

## `node_comments`

Один поток комментариев на узел. Ревизии — отдельные `solve_nodes` (`kind=revision`), комментарии живут на их `node_id`.

| Поле        | Смысл                       |
| ----------- | --------------------------- |
| `node_id`   | узел (корень / ревизия / …) |
| `author_id` | автор                       |
| `body`      | текст (trim, non-empty)     |
| timestamps  | `created_at`, `updated_at`  |

**RLS:** select как у видимости `solve_nodes` (в т.ч. grantee); insert — владелец / org member / grantee / admin; delete — автор, владелец узла или admin. Bulk: RPC `delete_node_comments(node_id)` (owner/admin). Имена авторов — `profiles.display_name` (authenticated SELECT profiles).

---

## `comparisons`

`owner_id`, `org_id`, `node_ids`, timestamps. Без soft-delete.

---

## Sharing

| Ресурс                 | Unshare («Закрыть доступ»)                               |
| ---------------------- | -------------------------------------------------------- |
| Личный (`org_id` null) | Дубль + soft-delete старого корня                        |
| Org                    | Только revoke link / remove grants — **узел не удалять** |

Share-link на org-корнях **разрешён** + **UI warning**. Публичный `/share/[token]` — RPC `get_shared_node` (title, model, result, children, comments); UI как shared task viewer без «Создать копию». Комментарии: гости — просмотр + ссылка на вход; вошедшие — `add_comment_by_share_token` / `delete_own_comment_by_share_token` (`083_share_public_comments`).

Direct grant: UI принимает **email или UUID**; серверный RPC `share_grant_by_identifier` резолвит получателя, пишет `share_grants` + notification + audit. Ответ при валидном формате обезличен (нет «пользователь не найден»). SELECT корня (+ детей) для grantee — через `has_share_grant_access` (SECURITY DEFINER, без RLS-рекурсии `solve_nodes` ↔ `share_grants`).

**Soft-lock while shared:** `node_has_active_share(id)` — есть не-отозванный link или grant. `BEFORE UPDATE` trigger блокирует смену контента (model/result/title/…); разрешены только trash-поля (`deleted_at`, `deleted_by_org_owner`, `updated_at`). Снятие последнего канала → снова editable. Owner/grantee UI: shared viewer (результат + RO модель + RO what-if + комментарии + «Создать копию»); полная правка — после копии или после закрытия доступа.

Fork («Создать копию»): корень+дети, исходник остаётся; при org у источника — модалка личное | в org (later если UI org off).

При soft-delete корня с активным share: revoke links/grants + audit + delete.

---

## `solver_mismatch_events`

Узкий лог расхождений native vs library (без jsonb). Пишется клиентом после фоновой сверки.
Только `kind === mismatch` (дрейф \(Z\)); `alternate_optima` (тот же \(Z\), другой \(x\)) в таблицу не пишется.

| Поле                                    | Смысл                    |
| --------------------------------------- | ------------------------ |
| `actor_id`                              | кто считал               |
| `solve_node_id`                         | корень (nullable)        |
| `method`                                | обычно `lp`              |
| `label`                                 | `root` или label мутации |
| `native_z` / `library_z` / `max_abs_dx` | числа                    |

RLS: select/insert своих; app-admin — все. UI-браузера нет (alert + console).

---

## `audit_events` (без jsonb)

Фиксированные колонки, **без `payload jsonb`**, чтобы не раздувать БД.

| Поле                                | Смысл                                             |
| ----------------------------------- | ------------------------------------------------- |
| `id`                                | uuid                                              |
| `created_at`                        | timestamptz                                       |
| `actor_id`                          | uuid                                              |
| `org_id`                            | uuid null — для org-scoped событий                |
| `action`                            | text/enum (см. ниже)                              |
| `entity_type`                       | text (`solve_nodes`, `share_links`, …)            |
| `entity_id`                         | uuid                                              |
| `target_user_id`                    | uuid null (владельц узла / получатель grant)      |
| `visibility_from` / `visibility_to` | text null (`private`/`org`/…)                     |
| …                                   | при необходимости ещё 1–2 узких колонки, не jsonb |

**MVP actions (основные):** create/delete решений; visibility/attach; share link/grant create/revoke; `session_revoke` / `session_revoke_others` (`entity_type: device_sessions`).  
Фильтры на UI — у app-`admin` и `org_owner` later/потом.

**RLS для `org_owner`:** видит строки audit **только** с `org_id` ∈ своих org, где он `org_owner`.  
App-`admin` — по политике платформы (шире), отдельно.

---

## `notifications`

| type (MVP+)                 | Когда                                              |
| --------------------------- | -------------------------------------------------- |
| `share_incoming`            | grant                                              |
| `template_publish_pending`  | user отправил шаблон на модерацию (всем admin/mod) |
| `template_publish_approved` | модератор одобрил заявку (автору)                  |
| `template_publish_rejected` | модератор отклонил заявку (автору)                 |
| `org_owner_hidden_node`     | org_owner soft-delete чужого сценария              |
| `org_invite`                | later (см. [`OPEN.md`](OPEN.md))                   |

**Доставка в UI (закреплено):**

| Фаза      | Механизм                                                                                              |
| --------- | ----------------------------------------------------------------------------------------------------- |
| **MVP**   | **Poll** таблицы `notifications` раз в **60 с** (допустимо дополнительно: при навигации / focus окна) |
| **Later** | Supabase **Realtime** — см. [`OPEN.md`](OPEN.md)                                                      |

---

## `device_sessions`

Клиентское присутствие для списка «Активные сеансы» в `/app/settings` (не замена `auth.sessions`).

| Поле              | Смысл                                                            |
| ----------------- | ---------------------------------------------------------------- |
| `user_id`         | владелец                                                         |
| `auth_session_id` | id строки в `auth.sessions` (JWT `session_id`)                   |
| `platform`        | `web` \| `tauri`                                                 |
| `os_family`       | `windows` \| `macos` \| `linux` \| `android` \| `ios` \| `other` |
| `label`           | грубая подпись («Windows · веб»)                                 |
| `user_agent`      | сырой UA (nullable)                                              |
| `last_seen_at`    | последний upsert присутствия                                     |

**RLS:** CRUD только своих строк (`user_id = auth.uid()`).  
**RPC:** `reconcile_device_sessions()` — удаляет сирот без живой `auth.sessions` (caller).  
**Revoke one:** Edge `session-revoke` → `admin_revoke_device_session` (service_role): delete `auth.sessions` + row + `audit_events.action = session_revoke`.  
**Revoke others:** client `signOut({ scope: 'others' })` + cleanup rows + audit `session_revoke_others`.

---

## Auth / admin (app)

Публичный email signup (`auth.signUp`); seed (в т.ч. `mod@example.com`); Edge `admin-create-user` + `admin-users` (list / ban / delete) + `session-revoke`; app-`admin`: users; app-`admin`/`mod`: публичный каталог + модерация. TOTP 2FA + список устройств на `/app/settings`.

---

## Гость / API solve

localStorage / SQLite; upload при логине; `solve` + `run_mutations`; size gates на solve; проверка `schema_version`. Метод **DLN** зарегистрирован в солвере (native + Edge), UI за `PUBLIC_SHOW_DLN` — см. [`OPEN.md`](OPEN.md).

---

## Later / не MVP

Канон-список отложенного: **[`OPEN.md`](OPEN.md)** (не дублировать сюда длинный backlog).
