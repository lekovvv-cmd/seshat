# Отчёт по Seshat MVP v0.1

## Назначение отчёта

Этот документ предназначен для нейросети-куратора или следующего инженерного агента, который будет продолжать работу над проектом **Seshat**.

Здесь зафиксировано:

- что было построено;
- какие проектные ограничения были соблюдены;
- какая архитектура получилась;
- какие проверки были выполнены;
- какое состояние у локального и удалённого GitHub-репозитория.

## Исходная задача

Пользователь попросил:

1. Прочитать `AGENTS.md`, `SPEC.md`, `CODEX_TASK.md`, `CSH_Seshat_Concept_Note.md`.
2. Построить полный Seshat MVP v0.1 строго по спецификации.
3. Не перезаписывать, не перемещать, не переименовывать и не удалять `CSH_Seshat_Concept_Note.md`.
4. Создать структуру репозитория.
5. Реализовать backend, frontend, examples, Prometheus config, Docker Compose, README и tests.
6. Запустить build/tests и исправить ошибки.
7. Затем сделать проект GitHub-репозиторием и запушить его.

Пользователь просил общаться с ним по-русски.

## Продуктовая суть проекта

Seshat - это детерминированный semantic log processor.

Цель MVP:

```txt
raw logs -> redaction -> deterministic semantic events -> Prometheus-compatible metrics
```

Seshat не является:

- чатботом для логов;
- LLM wrapper;
- заменой Prometheus;
- заменой Loki;
- generic AI log analyzer.

Главная идея MVP:

```txt
Seshat can turn chaotic raw logs into strict semantic events and Prometheus-compatible metrics.
```

## Важное ограничение по concept note

Файл `CSH_Seshat_Concept_Note.md` уже существовал в корне проекта.

Он был прочитан как источник продуктового контекста и оставлен на месте. Файл не был перезаписан, перемещён, переименован или удалён.

## Итоговая структура проекта

Проект реализован в корне `C:\Seshat`.

Основные файлы и директории:

```txt
C:\Seshat
  README.md
  REPORT.md
  package.json
  pnpm-lock.yaml
  pnpm-workspace.yaml
  docker-compose.yml
  .gitignore
  AGENTS.md
  SPEC.md
  CODEX_TASK.md
  CSH_Seshat_Concept_Note.md

  examples/
    events.yaml
    logs.txt

  prometheus/
    prometheus.yml

  backend/
    Dockerfile
    package.json
    tsconfig.json
    vitest.config.ts
    src/

  frontend/
    Dockerfile
    package.json
    tsconfig.json
    vite.config.ts
    index.html
    src/
```

`pnpm-workspace.yaml` был добавлен для локальной проверки в среде Codex, где был доступен `pnpm`, но не был доступен системный `npm`. Root `package.json` при этом содержит npm workspace scripts, как требовала спецификация.

## Реализованный backend

Backend реализован на:

- Node.js;
- TypeScript;
- Express;
- Zod;
- js-yaml;
- prom-client;
- tsx;
- Vitest.

Основные модули:

```txt
backend/src/schema/
  eventSchema.ts
  loadSchema.ts

backend/src/redaction/
  redactor.ts

backend/src/classifier/
  classifier.ts
  scoring.ts

backend/src/store/
  eventStore.ts

backend/src/metrics/
  prometheusMetrics.ts

backend/src/demo/
  demoLoader.ts

backend/src/routes/
  health.routes.ts
  schema.routes.ts
  classify.routes.ts
  ingest.routes.ts
  events.routes.ts
  stats.routes.ts
  metrics.routes.ts
  demo.routes.ts
```

### Schema loading

На старте backend загружает YAML-схему из:

```txt
examples/events.yaml
```

Схема валидируется через Zod.

Реализованные правила валидации:

- `version` обязателен;
- `events` обязателен и должен быть непустым массивом;
- `UNKNOWN` обязателен;
- имена event types должны быть uppercase snake case;
- severity ограничена значениями `low`, `medium`, `high`, `critical`, `unknown`;
- component должен быть непустой строкой;
- дубликаты event names запрещены;
- каждый non-UNKNOWN event должен иметь хотя бы один pattern или keyword;
- `UNKNOWN` должен иметь severity `unknown`;
- `UNKNOWN` должен иметь component `unknown`.

### Redaction

Реализован redaction слой до классификации и хранения.

Редактируются:

- emails;
- Bearer tokens;
- UUIDs;
- long numeric IDs длиной 6+ цифр;
- `user_id`;
- `order_id`;
- `request_id`;
- `token`;
- `api_key`;
- `password`;
- `secret`.

Примеры:

```txt
demo@example.com     -> [REDACTED_EMAIL]
Bearer abcdef123456  -> Bearer [REDACTED_TOKEN]
order_id=928312      -> order_id=[REDACTED_ID]
password=qwerty      -> password=[REDACTED_SECRET]
```

Raw logs не сохраняются. В событии хранится только sanitized log и sanitized preview длиной до 160 символов.

### Deterministic classifier

Классификатор реализован без LLM, без network calls, без randomness и без внешних AI API.

Pipeline:

```txt
input log line
  -> redaction
  -> service extraction
  -> normalization
  -> pattern matching
  -> status code matching
  -> keyword scoring
  -> UNKNOWN fallback
```

Поддержаны:

- pattern match с confidence `0.95`;
- HTTP 5xx status-code match с confidence `0.9`;
- keyword scoring по формуле из спецификации;
- fallback в `UNKNOWN` с confidence `0`.

HTTP 5xx detection поддерживает:

- `status=500`;
- `status_code=500`;
- `http 500`;
- `HTTP/1.1 500`;
- `status=502`;
- `status=503`;
- `status=504`.

Если service не передан явно, он извлекается из префикса вида:

```txt
[billing] ERROR ...
```

Если service не удалось определить, используется `unknown`.

### In-memory event store

База данных не используется.

Store хранит:

- recent events, максимум 500;
- total processed logs;
- counters by event type;
- counters by service;
- counters by severity;
- unknown count;
- redaction counters;
- last ingestion timestamp;
- агрегаты для Prometheus rendering.

Поддержаны методы:

- `recordEvent`;
- `getRecentEvents`;
- `getStats`;
- `getMetricsSnapshot`;
- `reset`.

### Prometheus metrics

Endpoint:

```txt
GET /metrics
```

Метрики генерируются из текущего состояния store.

Используются безопасные low-cardinality labels:

```txt
event_type
severity
component
service
field_type
```

Реализованные метрики:

```txt
seshat_processed_logs_total
seshat_log_events_total
seshat_unknown_events_total
seshat_redacted_fields_total
seshat_classifier_confidence_bucket
```

`*_total` серии отдаются как Prometheus counters. Для reset сценария метрики пересоздаются из state snapshot, а не держатся как необнуляемые глобальные counters.

Сырые логи, IDs, emails, tokens и request IDs не используются как labels.

### Backend API

Реализованы endpoints:

```txt
GET  /health
GET  /api/schema
GET  /api/schema/raw
PUT  /api/schema
POST /api/classify
POST /api/ingest
POST /api/demo/load
POST /api/demo/reset
GET  /api/events
GET  /api/stats
GET  /metrics
```

## Реализованные examples

### `examples/events.yaml`

Добавлена схема v0.1.0 со следующими event types:

- `PAYMENT_PROVIDER_TIMEOUT`;
- `PAYMENT_DECLINED`;
- `DB_TIMEOUT`;
- `AUTH_FAILED`;
- `HTTP_5XX`;
- `RATE_LIMITED`;
- `UNKNOWN`.

### `examples/logs.txt`

Добавлено 32 realistic demo logs.

Сервисы:

- billing;
- auth;
- api;
- gateway;
- worker.

Логи покрывают:

- payment provider timeouts;
- payment declined;
- DB timeouts;
- auth failures;
- HTTP 5xx;
- rate limiting;
- normal info logs, которые становятся `UNKNOWN`;
- emails;
- user IDs;
- order IDs;
- UUID request IDs;
- Bearer tokens;
- passwords;
- secrets;
- api keys.

## Реализованный frontend

Frontend реализован на:

- React;
- TypeScript;
- Vite;
- Tailwind CSS v4;
- Fetch API;
- local component state.

Не использовались:

- Next.js;
- SSR;
- Redux;
- Zustand;
- shadcn/ui;
- Material UI;
- Ant Design;
- Bootstrap.

### Визуальный стиль

UI сделан как техническая infra-console:

- светлый фон;
- белые панели;
- тонкие серые borders;
- оранжевый accent;
- плотные таблицы;
- badges;
- monospace для event types, logs и metrics;
- без playful gradients и без marketing landing page vibe.

### Frontend pages

Реализованы страницы:

```txt
Overview
Classifier
Schema
Events
Metrics
About
```

### Основные компоненты

```txt
AppShell
NavTabs
StatCard
EventBadge
SeverityBadge
MetricsPanel
EventTable
SchemaEditor
ClassifierPlayground
RawMetricsViewer
UnknownRatioBar
EmptyState
CodeBlock
Button
```

### API client

Реализован `frontend/src/api/client.ts`.

Использует Fetch API.

Base URL:

```txt
http://localhost:8080
```

Может быть переопределён через:

```txt
VITE_API_BASE_URL
```

Реализованные функции:

- `getHealth`;
- `getStats`;
- `getEvents`;
- `getSchema`;
- `getRawSchema`;
- `updateSchema`;
- `classifyLog`;
- `ingestLogs`;
- `loadDemo`;
- `resetDemo`;
- `getMetrics`.

## Docker Compose и Prometheus

Добавлен `docker-compose.yml`, который поднимает:

- backend на `8080`;
- frontend на `5173`;
- Prometheus на `9090`.

Добавлен `prometheus/prometheus.yml`:

```yaml
global:
  scrape_interval: 5s

scrape_configs:
  - job_name: "seshat"
    metrics_path: "/metrics"
    static_configs:
      - targets: ["backend:8080"]
```

Команды в root `package.json`:

```json
{
  "dev": "concurrently \"npm run dev --workspace backend\" \"npm run dev --workspace frontend\"",
  "build": "npm run build --workspace backend && npm run build --workspace frontend",
  "test": "npm run test --workspace backend",
  "docker:up": "docker compose up --build",
  "docker:down": "docker compose down"
}
```

## README

Добавлен подробный `README.md` с разделами:

- What is Seshat?
- Why?
- What this MVP proves
- What this MVP does
- What this MVP does not do
- Architecture
- Quick start
- Run with Docker Compose
- Run locally
- API
- Event schema
- Classification model
- Redaction
- Prometheus metrics
- Label cardinality warning
- Demo flow
- Project structure
- Roadmap
- Concept note

README явно указывает:

```txt
The original product concept is stored in CSH_Seshat_Concept_Note.md.
```

Также README содержит curl-примеры для:

- `/health`;
- `/api/classify`;
- `/metrics`.

## Тесты

Добавлены Vitest tests:

```txt
backend/src/tests/classifier.test.ts
backend/src/tests/redactor.test.ts
backend/src/tests/schema.test.ts
```

Покрытие:

### Classifier

- pattern match возвращает `PAYMENT_PROVIDER_TIMEOUT`;
- keyword match возвращает `AUTH_FAILED`;
- HTTP 500 возвращает `HTTP_5XX`;
- normal info log возвращает `UNKNOWN`;
- классификация детерминирована для одинакового input.

### Redactor

- redacts email;
- redacts Bearer token;
- redacts order_id;
- redacts user_id;
- redacts UUID;
- sensitive values не протекают в sanitized log.

### Schema

- valid schema passes;
- schema without UNKNOWN fails;
- duplicate event names fail;
- invalid severity fails;
- lowercase event name fails.

## Выполненные проверки

В среде Codex системные `node` и `npm` изначально не были доступны в `PATH`.

Для проверки использовались bundled runtime пути:

```txt
Node:
C:\Users\anton\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe

pnpm:
C:\Users\anton\.cache\codex-runtimes\codex-primary-runtime\dependencies\bin\pnpm.cmd

git:
C:\Users\anton\.cache\codex-runtimes\codex-primary-runtime\dependencies\native\git\cmd\git.exe
```

### Dependency install

Зависимости были установлены через `pnpm install`.

Для pnpm 11 был добавлен `pnpm-workspace.yaml`, потому что pnpm не использует `workspaces` из `package.json`.

Также была добавлена настройка:

```yaml
onlyBuiltDependencies:
  - esbuild
```

Это нужно для локальной проверки через pnpm. Root npm scripts остались соответствующими SPEC.

### Build

Backend build прошёл:

```txt
tsc -p tsconfig.json
```

Frontend build прошёл:

```txt
tsc -p tsconfig.json && vite build
```

### Tests

Backend tests прошли:

```txt
3 test files passed
16 tests passed
```

### Runtime smoke

Были подняты backend и frontend локально:

```txt
Backend:  http://localhost:8080
Frontend: http://localhost:5173
```

Проверены:

- `GET /health`;
- `POST /api/classify`;
- `POST /api/demo/load`;
- `GET /api/stats`;
- `GET /api/events`;
- `GET /metrics`;
- frontend page load.

`POST /api/demo/load` обработал 32 строки.

### Frontend QA

Browser plugin в сессии был недоступен, поэтому использовался Playwright fallback с локальным Chrome:

```txt
C:\Program Files\Google\Chrome\Application\chrome.exe
```

Проверенный flow:

```txt
app loads -> first meaningful screen renders -> Classifier interaction returns a semantic event without runtime errors
```

Проверки:

- page title: `Seshat Console`;
- URL: `http://localhost:5173/`;
- Overview содержит meaningful content;
- Vite/framework overlay отсутствует;
- console errors/warnings отсутствуют;
- Classifier interaction возвращает `PAYMENT_PROVIDER_TIMEOUT`;
- sanitized log содержит `order_id=[REDACTED_ID]`;
- mobile viewport показывает Overview и основные controls.

Во время QA был найден 404 на favicon. Исправлено добавлением inline SVG favicon в `frontend/index.html`.

### Docker Compose validation

Команда:

```txt
docker compose config
```

прошла и показала валидный compose config.

Docker выдал предупреждение:

```txt
Error loading config file: open C:\Users\anton\.docker\config.json: Access is denied.
```

Это предупреждение относится к локальному Docker config пользователя, не к compose-файлу проекта.

Полный `docker compose up --build` не выполнялся после публикации, но compose config валиден.

## Git и GitHub

Проект был превращён в git repository.

Локальное состояние:

```txt
branch: main
commit: c3fa33f Initial Seshat MVP
working tree: clean
```

Git identity был задан локально для репозитория:

```txt
user.name = Codex
user.email = codex@seshat.local
```

Затем пользователь настроил GitHub CLI.

Проверка `gh auth status` после перезагрузки:

```txt
Logged in to github.com account lekovvv-cmd
Git operations protocol: https
Token scopes: gist, read:org, repo, workflow
```

Удалённый GitHub repository создан командой:

```txt
gh repo create seshat --private --source . --remote origin --push
```

Итоговый remote:

```txt
origin https://github.com/lekovvv-cmd/seshat.git
```

GitHub repository:

```txt
https://github.com/lekovvv-cmd/seshat
```

Visibility:

```txt
PRIVATE
```

Default branch:

```txt
main
```

## Текущее состояние

На момент этого отчёта:

- локальный репозиторий создан;
- initial commit сделан;
- remote GitHub repo создан;
- `main` запушен на `origin/main`;
- working tree был чистым до создания этого отчёта;
- после добавления `REPORT.md` его нужно закоммитить и запушить отдельным commit.

## Рекомендованные следующие шаги

1. Закоммитить этот отчёт:

```bash
git add REPORT.md
git commit -m "Add implementation report"
git push
```

2. Решить, должен ли repository оставаться private или стать public.

3. Запустить полный Docker flow:

```bash
npm run docker:up
```

4. Проверить Prometheus UI:

```txt
http://localhost:9090
```

и query:

```txt
seshat_log_events_total
```

5. Добавить GitHub Actions CI для:

- backend tests;
- backend build;
- frontend build;
- Docker compose validation.

6. Добавить screenshots или GIF demo в README, если проект планируется показывать публично.

7. Подумать о v0.2:

- import/export schema;
- batch ingest textarea в UI;
- Grafana dashboard example;
- richer event taxonomy;
- file/stdin ingestion;
- regression fixture runner для known logs.

## Ключевые инженерные решения

### Почему нет Image Gen

В процессе работы был доступен frontend app builder skill, который обычно требует image concept для новых UI.

Но для этого проекта Image Gen не использовался, потому что:

- SPEC уже задавал конкретное UI-направление;
- MVP явно запрещал OpenAI и external AI APIs;
- frontend является технической консолью, а не visual marketing surface;
- UI можно было реализовать детерминированно из спецификации.

### Почему метрики генерируются из store snapshot

Спецификация требовала reset demo и сброс custom Prometheus counters.

Так как настоящие counters в `prom-client` необратимы, метрики генерируются из текущего in-memory state в новом Registry при каждом `/metrics` request. Это позволяет корректно reset-ить demo state и при этом отдавать Prometheus-compatible counter exposition.

### Почему добавлен `pnpm-workspace.yaml`

SPEC требовал npm workspaces в `package.json`.

Они добавлены.

Но в среде проверки отсутствовал системный `npm`, зато был bundled `pnpm`. Чтобы выполнить build/test, был добавлен `pnpm-workspace.yaml`. Это не ломает npm workflow и помогает локальной верификации.

### Почему repository private

GitHub repo был создан как private по умолчанию, чтобы не публиковать проект наружу без явного решения пользователя.

## Краткий итог

Seshat MVP v0.1 реализован как полный рабочий proof of concept:

```txt
raw logs
  -> redaction
  -> schema-based deterministic classifier
  -> semantic events
  -> Prometheus-compatible metrics
  -> Seshat Console
```

Проект собирается, backend tests проходят, runtime endpoints работают, UI прошёл smoke QA, GitHub repository создан и initial commit опубликован.
