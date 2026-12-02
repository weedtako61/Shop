# AUTOFIT.

Интернет-магазин автоаксессуаров и инвентаря для домашних тренировок. Проект разделён на асинхронный API на FastAPI и SPA на React 18 + TypeScript. В каталоге есть восемь демонстрационных товаров; для автономного просмотра фронтенда предусмотрен mock-режим.

## Структура

- `backend/` — FastAPI, SQLAlchemy 2 async, SQLite, Pydantic v2, Alembic, seed и тесты.
- `frontend/` — Vite, React, TypeScript strict, Tailwind, TanStack Query, Vitest.

## Запуск backend

Требуется Python 3.11 или новее.

```bash
cd backend
python -m venv .venv
# Linux/macOS:
source .venv/bin/activate
# Windows PowerShell:
# .venv\Scripts\Activate.ps1
pip install -r requirements.txt
cp .env.example .env
python scripts/generate_placeholders.py
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload
```

API доступно на `http://localhost:8000/api/v1`; liveness и readiness: `/health` и `/health/ready`. Документация OpenAPI включается переменной `DOCS_ENABLED=true`.

### Конфигурация backend

Все параметры задаются переменными окружения или через `backend/.env`:

| Переменная | Назначение | Значение по умолчанию |
|---|---|---|
| `DATABASE_URL` | Async URL базы данных | `sqlite+aiosqlite:///./autofit.db` |
| `ENV` | Режим `dev` или `prod` | `dev` |
| `ADMIN_API_KEY` | Секретный ключ для входа в админку и заголовка `X-Admin-Key` | пусто (задайте вручную) |
| `CORS_ORIGINS` | Список origin через запятую | локальные Vite/React адреса |
| `CART_TTL_DAYS` | Срок хранения корзин | `30` |
| `MAX_CART_ITEM_QTY` | Максимальное количество при добавлении | `20` |
| `DOCS_ENABLED` | Включить Swagger/OpenAPI | `true` |
| `AUTO_CREATE_TABLES` | Создавать таблицы при запуске dev | `true` |
| `LOG_LEVEL` | Уровень логирования | `INFO` |

В production приложение не запустится без непредсказуемого `ADMIN_API_KEY` длиной от 32 символов и при wildcard-origin в CORS. Для локальной разработки также задайте свой ключ в `backend/.env`, например `ADMIN_API_KEY=ваш-длинный-локальный-секрет`. Не коммитьте настоящий `.env`. В production таблицы создаются только миграциями.

### Миграции, seed и тесты

```bash
cd backend
alembic upgrade head
python -m app.seed
pytest
ruff check .
```

Для миграций используется async env Alembic с `render_as_batch=True` и `compare_type=True`. Seed безопасен для повторного запуска: он заполняет каталог только при пустой таблице товаров. Заглушки изображений генерируются командой `python scripts/generate_placeholders.py` в `backend/static/products/`.

## Запуск frontend

Требуется Node.js 20 или новее.

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

### Конфигурация frontend

- `VITE_API_URL` — базовый URL API, по умолчанию `http://localhost:8000/api/v1`.
- `VITE_USE_MOCK=true` — автономный mock-режим с теми же категориями и товарами; `false` использует backend.

Команды проверки:

```bash
npm run lint
npm test
npm run build
```

## Админ-панель

После запуска backend и frontend откройте:

- Локально: `http://localhost:5173/admin`
- Внутренние разделы: `#/dashboard`, `#/orders`, `#/products` (маршруты на hash).

Для входа используйте значение `ADMIN_API_KEY` из `backend/.env`. Проверка ключа выполняется через `GET /api/v1/admin/session`. Ключ хранится только в памяти вкладки и `sessionStorage`, удаляется при выходе, по 30 минутам бездействия и при ответе API `403`. Не передавайте ключ в URL, frontend `.env` или публичный код.

Администратор может просматривать статистику, заказы и товары, менять остатки, скрывать и восстанавливать товары, менять статусы заказов, просматривать историю статусов, экспортировать заказы в CSV и загружать изображения JPEG/PNG/WebP до 3 МБ. Загрузка сохраняет оптимизированный WebP в `backend/static/uploads/`.

### Обновление существующей базы

Перед обновлением сделайте резервную копию `backend/autofit.db`, затем из `backend/` выполните:

```powershell
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
alembic upgrade head
```

Новая ревизия `0002_order_status_history` создаёт историю статусов и заполняет её текущим статусом существующих заказов. Таблицы заказов и строк заказа не пересоздаются. После миграции перезапустите backend.

### Продакшен: SPA fallback

Для nginx направляйте `/admin` и hash-маршруты на тот же `index.html`, что и витрину. Пример для собранного frontend:

```nginx
location / {
    try_files $uri $uri/ /index.html;
}
```

API и раздачу `/static/` проксируйте на backend отдельно. Если frontend и API размещены на разных origin, добавьте origin магазина в `CORS_ORIGINS` backend.

### Проверки

Из `backend/`:

```bash
pytest
ruff check .
```

Из `frontend/`:

```bash
npm test
npm run lint
npm run build
```

Админские тесты покрывают проверку ключа и троттлинг, восстановление товара, историю переходов заказа, статистику, CSV и загрузку изображений. В frontend добавлены тесты для хранения ключа в `sessionStorage`, выхода при `403` и автоматического выхода после бездействия.
## Docker

Сборка backend-образа выполняется из каталога `backend`:

```bash
docker build -t autofit-api .
docker run --rm -p 8000:8000 --env-file .env autofit-api
```

Для production заранее выполните миграции отдельной командой/задачей деплоя, установите надёжный ключ администратора и отключите `AUTO_CREATE_TABLES`.

## Основные API-маршруты

- `GET /api/v1/categories`, `GET /api/v1/products`, `GET /api/v1/products/{slug}`
- `GET /api/v1/cart`, `POST /api/v1/cart/items`, `PATCH /api/v1/cart/items/{product_id}`, `DELETE /api/v1/cart/items/{product_id}`, `DELETE /api/v1/cart`
- `POST /api/v1/orders`, `GET /api/v1/orders/{order_number}?phone_last4=NNNN`
- `GET /api/v1/admin/session`, `GET /api/v1/admin/stats`, `GET/POST /api/v1/admin/products`, `GET/PATCH/DELETE /api/v1/admin/products/{id}`, `GET /api/v1/admin/orders`, `GET /api/v1/admin/orders/{id}`, `PATCH /api/v1/admin/orders/{id}/status`, `GET /api/v1/admin/orders/export.csv`, `POST /api/v1/admin/uploads`

Для операций корзины и заказов передаётся `X-Session-ID` в формате UUID v4. Для оформления заказа обязателен UUID в `Idempotency-Key`; для административных запросов требуется `X-Admin-Key`.

## Допущения

- Доставка и промокоды пока имеют нулевые значения; расширение предусмотрено в единственной функции `calculate_totals()`.
- Mock-режим предназначен для демонстрации интерфейса в одном сеансе браузера и хранит состояние корзины в памяти вкладки.
- Интерфейс рассчитан на русский язык и рублёвые цены; онлайн-оплата и интеграция с транспортными компаниями не входят в контракт.
