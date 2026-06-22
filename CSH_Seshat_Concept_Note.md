# CSH / Seshat — концепция проекта

## 1. Откуда появилась идея

Идея родилась после обсуждения истории Prometheus.

Prometheus был создан инженерами SoundCloud как внутренний инструмент мониторинга для микросервисной инфраструктуры. Это вдохновило на мысль: крутые open-source infrastructure-проекты часто рождаются не из абстрактной теории, а из реальной боли инженеров.

Prometheus дал миру удобный способ собирать и хранить числовые метрики. Он как будто “принёс огонь” внутрь чёрного ящика процессов: сервисы, контейнеры, Kubernetes-ноды и приложения стали измеримыми.

Отсюда появилась идея нового проекта:

**А что, если сделать нечто похожее для логов, но не просто хранилище логов, а слой, который превращает хаос текстовых логов в смысловые, детерминированные метрики?**

---

## 2. Проблема

В observability обычно есть три основных типа сигналов:

- **metrics** — числовые метрики;
- **logs** — текстовые события;
- **traces** — цепочки запросов между сервисами.

Prometheus хорошо работает с метриками.  
Grafana визуализирует метрики и другие источники данных.  
Loki, ELK, OpenSearch, Splunk и похожие системы работают с логами.

Но проблема в том, что логи часто остаются хаотичным текстом.

Пример:

```text
ERROR payment failed: provider timeout for order_id=928312
```

Человек понимает, что это ошибка платежа из-за таймаута провайдера. Но система мониторинга сама по себе обычно видит просто строку текста.

Чтобы сделать из этого полезный сигнал, инженеры часто пишут regex, grok-парсеры, кастомные правила, log queries и алерты. Это работает, но плохо масштабируется, ломается при изменении формата логов и требует постоянной ручной поддержки.

---

## 3. Основная идея

**CSH / Seshat** — это semantic observability engine.

Он принимает сырые логи и превращает их в строгие смысловые события и Prometheus-compatible метрики.

Не просто:

```text
logs → search
```

А:

```text
logs → semantic events → deterministic metrics → Prometheus/Grafana alerts
```

То есть система читает лог, понимает его смысл в рамках заранее заданной схемы и выдаёт строго ограниченный результат.

Пример входного лога:

```text
ERROR payment failed: provider timeout for order_id=928312
```

Пример результата:

```json
{
  "event_type": "PAYMENT_PROVIDER_TIMEOUT",
  "severity": "HIGH",
  "component": "payment",
  "metric": "payment_provider_timeout_total",
  "confidence": 0.97
}
```

Дальше это превращается в метрику:

```text
seshat_log_events_total{event_type="PAYMENT_PROVIDER_TIMEOUT", service="billing"} 1
```

Эту метрику уже может забрать Prometheus, а Grafana может построить дашборд или алерт.

---

## 4. Главный принцип: не болтающая нейросеть, а строгий классификатор

Ключевая идея проекта — не делать “чатик по логам”.

Обычная LLM может галлюцинировать, отвечать нестабильно, быть дорогой и непредсказуемой. Для observability это опасно.

CSH / Seshat должен работать иначе:

- есть заранее заданная схема событий;
- модель может выбирать только из разрешённых `event_type`;
- результат валидируется через JSON Schema;
- если модель не уверена, она не выдумывает, а возвращает `UNKNOWN`;
- все версии схем и модели фиксируются;
- поведение должно быть максимально детерминированным.

Пример допустимых типов событий:

```text
AUTH_FAILED
DB_TIMEOUT
HTTP_5XX
PAYMENT_DECLINED
PAYMENT_PROVIDER_TIMEOUT
OOM_KILLED
RATE_LIMITED
UNKNOWN
```

Идея:

```text
нейросеть не объясняет логи;
нейросеть нормализует логи в строгие события.
```

---

## 5. Название Seshat

Рабочее название проекта — **Seshat**.

Seshat — египетская богиня письма, записей, измерений, знания и учёта. Это идеально ложится на идею проекта:

```text
логи = записи
метрики = измерения
семантика = знание
observability = порядок из хаоса
```

Мифология проекта:

```text
Prometheus brought fire to metrics.
Seshat brings meaning to logs.
```

Или по-русски:

```text
Prometheus принёс огонь в метрики.
Seshat приносит смысл в логи.
```

Ещё один образ:

```text
Prometheus освещает чёрный ящик процессов.
Seshat читает письмена внутри этого ящика.
```

---

## 6. Возможная архитектура

Базовая архитектура:

```text
Application logs
      ↓
Collector
Fluent Bit / Vector / OpenTelemetry Collector
      ↓
CSH / Seshat processor
      ↓
Parser layer
JSON / regex / known formats
      ↓
Semantic classifier
log line → event_type + fields
      ↓
Metrics generator
      ↓
/metrics endpoint
      ↓
Prometheus scrape
      ↓
Grafana dashboards / alerts
```

Seshat может работать как отдельный сервис в Kubernetes.

Он получает поток логов, классифицирует их, агрегирует события и отдаёт `/metrics`, совместимый с Prometheus.

Пример endpoint:

```text
GET /metrics
```

Пример метрик:

```text
seshat_log_events_total{event_type="DB_TIMEOUT", service="api"} 42
seshat_log_events_total{event_type="AUTH_FAILED", service="auth"} 128
seshat_unknown_events_total{service="billing"} 17
seshat_classification_confidence_bucket{event_type="PAYMENT_PROVIDER_TIMEOUT", le="0.9"} 5
```

---

## 7. Почему это может быть полезно

### 7.1. Legacy-приложения

У старых приложений часто нет нормальных Prometheus metrics, но есть логи.

Seshat может извлекать из логов смысловые метрики без переписывания приложения.

### 7.2. Бизнес-метрики из логов

Например, для платежной системы можно получить:

```text
PAYMENT_STARTED
PAYMENT_SUCCESS
PAYMENT_DECLINED
PAYMENT_PROVIDER_TIMEOUT
FRAUD_CHECK_FAILED
REFUND_CREATED
```

И дальше строить метрики:

```text
payment_success_total
payment_declined_total
payment_provider_timeout_total
refund_created_total
```

### 7.3. Меньше regex-ада

Вместо сотен ручных regex-правил можно использовать гибрид:

```text
известные логи → быстрые правила
новые/сложные логи → semantic classifier
непонятные логи → UNKNOWN
```

### 7.4. Алерты по смыслу, а не по строкам

Не надо алертить на сырое слово `error`.

Лучше алертить на смысл:

```text
DB_TIMEOUT растёт
PAYMENT_PROVIDER_TIMEOUT растёт
AUTH_FAILED резко вырос
UNKNOWN_LOG_RATIO стал слишком высоким
```

---

## 8. Важные технические ограничения

### 8.1. Cardinality

Нельзя превращать `user_id`, `request_id`, `email`, `order_id` и другие уникальные значения в Prometheus labels.

Плохо:

```text
seshat_log_events_total{user_id="123", order_id="928312"}
```

Хорошо:

```text
seshat_log_events_total{event_type="PAYMENT_PROVIDER_TIMEOUT", service="billing"}
```

### 8.2. Детерминизм

Нужно стремиться к стабильному результату:

- fixed model version;
- fixed schema version;
- temperature = 0;
- constrained output;
- JSON Schema validation;
- fallback в `UNKNOWN`;
- тестовый набор логов для проверки регрессий.

### 8.3. Стоимость

Нельзя каждый лог отправлять в большую LLM.

Нужен гибридный подход:

```text
known patterns → rules/templates
unknown patterns → small local model/classifier
complex offline analysis → bigger model
```

### 8.4. Безопасность

Логи могут содержать:

- токены;
- email;
- IP;
- user_id;
- payment data;
- private data.

До обработки моделью нужен redaction/sanitization слой.

---

## 9. MVP

Минимальная версия Seshat может делать следующее:

1. Читать логи из файла, stdin или HTTP endpoint.
2. Поддерживать простую YAML-схему событий.
3. Классифицировать лог в один из event_type.
4. Возвращать `UNKNOWN`, если событие не распознано.
5. Генерировать Prometheus metrics.
6. Отдавать `/metrics`.
7. Иметь простой dashboard для Grafana.
8. Иметь demo-пример с fake-приложением.

Пример YAML-схемы:

```yaml
events:
  - name: DB_TIMEOUT
    description: Database timeout or connection timeout
    severity: high

  - name: AUTH_FAILED
    description: Failed login or invalid credentials
    severity: medium

  - name: PAYMENT_PROVIDER_TIMEOUT
    description: External payment provider timeout
    severity: high

  - name: UNKNOWN
    description: Log line could not be classified
    severity: unknown
```

---

## 10. Возможное позиционирование

```text
Seshat is an open-source semantic log processor that turns raw application logs into deterministic Prometheus-compatible metrics.
```

Другие варианты:

```text
Seshat: semantic metrics from logs.

Seshat turns logs into signals.

Write logs. Get meaning.

The semantic layer for observability.

From raw logs to deterministic metrics.
```

---

## 11. Чем это не является

Seshat — не замена Prometheus.

Prometheus всё ещё собирает и хранит метрики.

Seshat — это слой до Prometheus, который помогает превратить логи в метрики.

Seshat — не замена Loki.

Loki хранит и ищет логи.

Seshat может работать рядом с Loki: Loki хранит сырые логи, а Seshat извлекает из них смысловые метрики.

Seshat — не чатбот для логов.

Главная цель — не “поговорить с логами”, а получить строгие, валидируемые, машинно-понятные события.

---

## 12. Мечта

В идеале Seshat мог бы стать open-source проектом в мире cloud-native observability.

Сначала маленький GitHub-проект.

Потом Helm chart.

Потом интеграция с Prometheus, Grafana, Loki и OpenTelemetry Collector.

Потом первые пользователи.

Потом CNCF sandbox.

Мечта звучит дерзко, но в этом и кайф.

Prometheus когда-то тоже был внутренней инженерной штукой SoundCloud.

А Seshat может быть проектом, который родился из простой идеи:

```text
логи уже содержат смысл;
надо просто научиться превращать этот смысл в метрики.
```

---

## 13. Короткая формула проекта

```text
Prometheus = metrics from systems.
Seshat = meaning from logs.
```

Или:

```text
Prometheus brought fire.
Seshat brings meaning.
```

---

## 14. Главное резюме

Идея не в том, чтобы сделать очередной “AI поверх логов”.

Идея в том, чтобы сделать строгий семантический слой между логами и метриками:

```text
stdin/file/log stream → classifier → semantic event → /metrics → Prometheus → Grafana
```

Проект можно начинать очень маленьким MVP:

- stdin input;
- YAML schema;
- rule-based classifier;
- `UNKNOWN` fallback;
- Prometheus `/metrics`;
- Grafana dashboard.

Если это заработает и будет полезно хотя бы в демо, дальше можно добавлять ML, OpenTelemetry, Kubernetes, Helm и интеграции с cloud-native stack.
