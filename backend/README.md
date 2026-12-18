# Instagram Backend · Этапы 1 и 2

Django управляет схемой PostgreSQL, пользователями и контентом. DRF обслуживает профили, JWT и подписки. Для будущего сервиса ленты подготовлено отдельное ASGI-приложение FastAPI с маршрутом проверки работоспособности. Redis подключён как Django cache. Состояние подписок хранится в PostgreSQL.

## Структура проекта

```text
backend/
├── .env.example
├── .gitignore
├── docker-compose.yml
├── manage.py
├── requirements.txt
├── README.md
├── config/
│   ├── __init__.py
│   ├── asgi.py
│   ├── settings.py
│   └── urls.py
├── users/
│   ├── __init__.py
│   ├── admin.py
│   ├── models.py
│   ├── permissions.py
│   ├── serializers.py
│   ├── tests.py
│   ├── urls.py
│   ├── views.py
│   └── migrations/
│       ├── __init__.py
│       └── 0001_initial.py
├── content/
│   ├── __init__.py
│   ├── admin.py
│   ├── models.py
│   └── migrations/
│       ├── __init__.py
│       ├── 0001_initial.py
│       └── 0002_comment_post_fk.py
└── feed/
    ├── __init__.py
    └── main.py
```

## Локальный запуск

Понадобятся Python 3.12+, Docker Engine и Compose v2. Проект и оба Django-приложения уже созданы. Выполни команды из каталога Instagram.

1. Создай окружение и установи зависимости.

   ```bash
   cd backend
   python3 -m venv .venv
   source .venv/bin/activate
   python -m pip install -r requirements.txt
   ```

2. Создай локальные настройки. Команда сохраняет существующий файл, если он уже есть. Для уже поднятой базы укажи её хост, порт, пользователя, пароль и имя в `.env`.

   ```bash
   python - <<'PY'
   import os
   import secrets
   from pathlib import Path

   path = Path(".env")
   if not path.exists():
       values = Path(".env.example").read_text()
       values = values.replace("POSTGRES_PASSWORD=\n", f"POSTGRES_PASSWORD={secrets.token_urlsafe(32)}\n")
       values = values.replace("DJANGO_SECRET_KEY=\n", f"DJANGO_SECRET_KEY={secrets.token_urlsafe(64)}\n")
       with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as stream:
           stream.write(values)
   PY
   ```

   В `config/settings.py` уже установлены `AUTH_USER_MODEL = "users.User"`, движок `django.db.backends.postgresql` и параметры JWT. Для локальной раздачи загруженных аватарок через Django установи `DJANGO_DEBUG=1` в `.env`. В production файлы из `MEDIA_ROOT` раздаёт отдельный медиасервер.

3. Запусти инфраструктуру и проверь состояние. При использовании своего PostgreSQL и Redis переходи к следующему шагу.

   ```bash
   docker compose up -d --wait
   docker compose ps
   docker compose exec redis redis-cli ping
   ```

   Порты на хосте по умолчанию — 55432 для PostgreSQL и 56379 для Redis. Если процесс Django запускается в другой сети, задай адреса доступных ему сервисов.

4. Примени версионированные миграции и создай администратора.

   ```bash
   python manage.py check
   python manage.py migrate
   python manage.py showmigrations users content
   python manage.py createsuperuser
   ```

   Используй новую базу или базу с совместимой историей миграций и моделью `users.User` с первого запуска. После изменения моделей новые миграции генерируются командой `python manage.py makemigrations users content`. Вторая миграция контента добавляет составной внешний ключ PostgreSQL для дерева комментариев.

5. Запусти тесты и API. Для тестов Django создаёт отдельную базу, поэтому пользователю PostgreSQL нужно право `CREATEDB`. Пользователь из Compose имеет это право.

   ```bash
   python manage.py test
   python manage.py runserver 127.0.0.1:8000
   ```

   Админка доступна на [localhost:8000/admin](http://127.0.0.1:8000/admin/). Для проверки FastAPI во втором терминале из каталога backend выполни:

   ```bash
   source .venv/bin/activate
   uvicorn feed.main:app --port 8001
   ```

   Открой [localhost:8001/health](http://127.0.0.1:8001/health). Эндпоинты ленты и live-лайков относятся к следующему этапу.

## API пользователей

Все пути начинаются с `/api/`. Регистрация, логин и обновление токена открыты. Для остальных маршрутов передай заголовок `Authorization: Bearer <access>`. Списки разбиты на страницы по 25 записей (`?page=2`).

| Метод | Путь | Действие |
|---|---|---|
| POST | auth/register/ | Создать пользователя по username, email и password |
| POST | auth/login/ | Обменять email и пароль на access и refresh |
| POST | auth/refresh/ | Передать refresh и получить новый access |
| GET | users/me/ | Узнать свой ID и получить свой профиль |
| GET | users/{id}/ | Карточка профиля и три счётчика |
| PATCH, PUT | users/{id}/ | Изменить свой профиль. PATCH поддерживает частичное обновление |
| POST | users/{id}/follow/ | Подписаться или отправить заявку |
| DELETE | users/{id}/follow/ | Отписаться или отозвать свою заявку |
| GET | users/{id}/followers/ | Подтверждённые подписчики |
| GET | users/{id}/following/ | Подтверждённые подписки |
| GET | users/requests/ | Входящие заявки текущего пользователя |
| POST | users/{applicant_id}/request/ | Принять входящую заявку этого пользователя |
| DELETE | users/{applicant_id}/request/ | Отклонить входящую заявку этого пользователя |

Счётчики и карточка закрытого профиля видны авторизованным пользователям. Списки связей закрытого аккаунта доступны владельцу и подтверждённым подписчикам. Закрытие профиля сохраняет подтверждённые связи. При открытии через API ожидающие заявки автоматически принимаются в одной транзакции. Повторная подписка возвращает существующий статус и HTTP 200, новая — 201. Удаление подписки идемпотентно. Повторное решение по уже обработанной заявке возвращает 404.

### Проверка через curl

Для команд с `jq` установи jq. Пример рассчитан на первый запуск с ещё свободными именем и почтой.

```bash
API=http://127.0.0.1:8000/api
read -rs -p 'Пароль нового пользователя: ' PHOTO_PASSWORD
echo
PAYLOAD=$(jq -n --arg p "$PHOTO_PASSWORD" '{username:"photo",email:"photo@example.org",password:$p}')
curl --fail-with-body -sS -X POST "$API/auth/register/" -H 'Content-Type: application/json' -d "$PAYLOAD"
TOKENS=$(curl --fail-with-body -sS -X POST "$API/auth/login/" -H 'Content-Type: application/json' -d "$PAYLOAD")
unset PHOTO_PASSWORD PAYLOAD
ACCESS=$(jq -r .access <<<"$TOKENS")
REFRESH=$(jq -r .refresh <<<"$TOKENS")
AUTH="Authorization: Bearer $ACCESS"
ME=$(curl --fail-with-body -sS -H "$AUTH" "$API/users/me/" | jq -r .id)
curl --fail-with-body -sS -X PATCH "$API/users/$ME/" -H "$AUTH" -H 'Content-Type: application/json' -d '{"bio":"Снимаю горы","is_private":true}'
curl --fail-with-body -sS -X POST "$API/auth/refresh/" -H 'Content-Type: application/json' -d "$(jq -n --arg r "$REFRESH" '{refresh:$r}')"
```

Чтобы загрузить аватар, укажи путь к своему файлу JPEG, PNG или WebP размером до 5 МБ.

```bash
read -r -p 'Путь к аватару: ' PHOTO_AVATAR
curl --fail-with-body -sS -X PATCH "$API/users/$ME/" -H "$AUTH" -F "avatar=@$PHOTO_AVATAR"
```

## Правила хранения контента

- Уникальная пара пользователь–пост защищает лайки и закладки от дубликатов. В карусели позиции уникальны в пределах публикации.
- У комментария может быть один родитель и несколько ответов. Составной внешний ключ удерживает ответы в том же посте. Идентификатор родителя меньше идентификатора ответа, поэтому цикл невозможен.
- История видна через `Story.objects` в интервале от создания включительно до истечения 24 часов исключительно. Истёкшие записи остаются в `Story.all_objects`. Физическое удаление файлов — отдельная операция хранения.
