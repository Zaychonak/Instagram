# Instagram

Я, Рахимова Зайнаб, создала этот проект вместе с Codex за 2 часа.

Локальная фотосеть с самостоятельным интерфейсом. Стек — React, Vite, Tailwind, Lucide, Django REST Framework, FastAPI, PostgreSQL, Redis и Nginx. Стандартный вход открывает только аккаунты этой установки.

## Быстрый запуск

В распакованной папке проекта выполните `bash start.sh` и откройте [Instagram](http://127.0.0.1:8080/). В ZIP для Ubuntu 24.04 x86-64 включены библиотеки Python 3.12, PostgreSQL, пакеты Node и готовый интерфейс. Нужны системные python3.12, redis-server и tar. Остановка — Ctrl+C. Данные остаются в папках .local/db и backend/media. Не запускайте скрипт через sudo.

В копии из GitHub скрипт использует Docker с Compose v2. При первом запуске требуется интернет. Для остановки выполните `docker compose down`.

## Библиотеки

Все версии Python перечислены в [requirements.lock](backend/requirements.lock), диапазоны зависимостей в [requirements.txt](backend/requirements.txt). Основные пакеты — Django, DRF, Simple JWT, psycopg, Pillow, redis, python-dotenv, FastAPI и Uvicorn. Интерфейс использует React, React DOM, Lucide, Inter, Vite, Tailwind, PostCSS и Autoprefixer. Полные списки — [package.json](frontend/package.json) и [package-lock.json](frontend/package-lock.json). Для пересборки с Node 22 выполните `cd frontend && npm ci && npm run build`.

## Запуск через Docker

В корне проекта выполните три команды:

```bash
docker compose up --build -d
docker compose ps -a
docker compose exec django python manage.py test
```

Откройте [приложение](http://localhost:8080) и нажмите **Продолжить**. Тестовый вход — mira.studio@example.test, пароль PhotoDemo-2026!. Можно зарегистрировать отдельный аккаунт. Пользователь начинает с пустой ленты, подписки доступны через поиск, рекомендации и «Интересное».

Сервис init применяет миграции, собирает статику и запускает seed_db. Завершение init с кодом 0 означает готовность данных. Девять авторов, семнадцать постов, комментарии, подписки и истории создаются один раз. Истории доступны сутки. Загруженные файлы, база и автоматически созданный JWT-секрет хранятся в именованных томах. Контейнер web публикует только локальный порт 8080. При переносе за пределы своего компьютера задайте собственные параметры окружения и исключите демовход.

## Компоненты

| Путь | Содержимое |
|---|---|
| docker-compose.yml, nginx/ | Единая точка входа, сервисы и тома |
| backend/config/ | Настройки, маршрутизация и выдача медиа с проверкой доступа |
| backend/users/ | Email/JWT, профили, подписки и заявки |
| backend/content/ | Контент, закладки, комментарии, уведомления, истории и seed_db |
| backend/feed/main.py | Асинхронная лента, курсор, лайки, обновления через Redis и SSE |
| frontend/src/ | Экран входа, лента, профиль, модальные окна, формы и темы |
| Instagram-design.md | Бриф аккаунта для дизайнера и контент-команды |
| start.sh | Автономный запуск из архива либо запуск Docker Compose из репозитория |

## Маршруты

Все запросы к данным используют JWT в заголовке Authorization Bearer. Файлы медиа выдаются по короткоживущему access-токену в cookie с путём /media/. Для закрытых профилей и архивных публикаций сервер повторно проверяет доступ, для историй проверяет срок действия.

| Метод | Путь | Действие |
|---|---|---|
| POST | /api/drf/auth/register/, /api/drf/auth/login/, /api/drf/auth/refresh/ | Регистрация по email, получение пары токенов и обновление |
| GET | /api/drf/me/, /api/drf/users/?q=, /api/drf/users/by-name/{username}/ | Текущий профиль, поиск и карточка автора |
| PATCH | /api/drf/users/{id}/ | Редактирование собственного профиля, multipart для аватара |
| POST, DELETE | /api/drf/users/{id}/follow/ | Подписка, отмена, отписка |
| POST, DELETE | /api/drf/users/{id}/request/ | Принять или отклонить входящую заявку |
| GET, POST | /api/drf/posts/ | Каталог с пагинацией или загрузка карусели. Передавать каждый файл в поле files |
| GET, PUT, PATCH, DELETE | /api/drf/posts/{id}/ | Просмотр, редактирование подписи, места и архивации, удаление |
| GET, POST | /api/drf/posts/{id}/comments/ | Список, комментарий или ответ с полем parent |
| PUT, DELETE | /api/drf/posts/{id}/bookmark/ | Добавление и снятие закладки |
| GET, POST | /api/drf/stories/ | Активные истории или загрузка файла в поле file |
| GET | /api/drf/notifications/ | Недавние лайки, комментарии, подписки и заявки |
| GET, POST | /api/drf/messages/ | Диалоги, фильтр по peer и отправка сообщений |
| POST | /api/drf/messages/{id}/read/ | Отметить входящие сообщения прочитанными |
| GET | /api/fast/feed | Лента текущего пользователя и подтверждённых подписок. Параметры limit и cursor |
| POST | /api/fast/posts/{id}/like | Переключение лайка, возврат is_liked и likes_count |
| GET | /api/fast/events | Поток обновлений счётчиков доступных публикаций |
| GET, POST | /api/v1/feed, /api/v1/posts/{id}/like | Альтернативные пути для ленты и переключателя |

У списка постов есть фильтры author=username, archived=1, reels=1 и saved=1. В ответах присутствуют автор, упорядоченные медиа, лайки, закладка и счётчики. Порядок медиа хранится в поле position и возвращается как order. Время хранится в UTC. В админку можно войти после создания администратора командой `docker compose exec django python manage.py createsuperuser`.

Демоизображения из коллекции обоев Ubuntu Noble: Monument Valley и Province of the South of France — orbitelambda, Northan Lights — mizuno, Clouds — Tibor Mokanszki. Имена демопрофилей вымышлены.
