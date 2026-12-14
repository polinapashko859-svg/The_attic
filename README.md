# The Attic

**The Attic** — социальная сеть для историй, зарисовок и общения. Клиент получает публикации и профили через собственный Express API; публикации и пользователи хранятся в PostgreSQL, сообщения и обсуждения — в MongoDB.

## Возможности

- Лента публикаций с поиском, фильтрацией по веткам, сортировкой и серверной пагинацией.
- Регистрация и вход с хешированием пароля и JWT.
- Создание, редактирование и удаление собственных публикаций.
- Лайки публикаций с сохранением в PostgreSQL и оптимистичным обновлением интерфейса.
- Поиск книг в Open Library и прикрепление выбранной книги к публикации как источника вдохновения.
- Публичные и личные профили, контакты и личные сообщения.
- Обсуждения публикаций и личные чаты в реальном времени через Socket.IO.
- Защита маршрутов авторизацией, ограничение частоты попыток входа и базовые HTTP-заголовки безопасности.
- REST API на Express, Sequelize/PostgreSQL и дополнительные учебные маршруты MongoDB/Mongoose.
- Страница 404, адаптивная навигация и ссылка перехода к основному содержимому.

Подробное описание HTTP-эндпоинтов и событий Socket.IO находится в [API.md](./API.md).

## Технологии

- Клиент: React, Vite, React Router, Axios.
- Сервер: Node.js, Express, Socket.IO.
- PostgreSQL: Sequelize и миграции.
- MongoDB: Mongoose.
- Проверки: Node.js Test Runner, Supertest, Vitest и React Testing Library.

## Запуск локально

Требуются Node.js 22.12+ и npm. Для полной работы нужны PostgreSQL и MongoDB.

1. Установите зависимости:

   ```sh
   npm ci
   npm ci --prefix client
   ```

2. Скопируйте `.env.example` в `.env` и задайте `JWT_SECRET`, `MONGO_URI` и `CLIENT_URL`. Настройки локального PostgreSQL находятся в `config/config.json`; перед запуском укажите там параметры своей базы данных.

3. Примените миграции и при необходимости загрузите демонстрационные записи:

   ```sh
   npx sequelize-cli db:migrate
   npm run seed:attic
   ```

Миграция `20261207180000-add-inspiration-book-to-sketches` добавляет к публикациям поле книги для вдохновения. Существующую базу необходимо обновить обычной командой `npx sequelize-cli db:migrate` до запуска новой версии приложения.

4. Запустите API и клиент в отдельных терминалах:

   ```sh
   npm run dev
   npm --prefix client run dev
   ```

По умолчанию API доступен на `http://127.0.0.1:3000`, клиент — на `http://127.0.0.1:5173`. Адрес API можно переопределить переменной `VITE_API_URL`; для Socket.IO при необходимости задаётся `VITE_SOCKET_URL`.

## Проверки

Для REST API-тестов необходим отдельный PostgreSQL database из секции `test` в `config/config.json`. Тесты создают и удаляют собственные записи с уникальными email и заголовками, не очищая базу целиком.

```sh
npx sequelize-cli db:create --env test
npx sequelize-cli db:migrate --env test
npm test
npm --prefix client test
npm --prefix client run lint
npm --prefix client run build
```

Для ручной проверки REST API можно использовать Postman или `curl`; примеры есть в [API.md](./API.md).

## Бесплатный публичный демо-хостинг

В репозитории подготовлены [Render Blueprint](./render.yaml) для API и [настройка SPA для Vercel](./client/vercel.json) для React-клиента. Внешние базы данных рекомендуются, чтобы не зависеть от временной файловой системы веб-сервиса:

- **React:** [Vercel Hobby](https://vercel.com/pricing).
- **Express и Socket.IO:** [Render Free Web Service](https://render.com/docs/free).
- **PostgreSQL:** [Neon Free](https://neon.com/pricing).
- **MongoDB:** [MongoDB Atlas Free](https://www.mongodb.com/pricing).

План действий:

1. Загрузите репозиторий в GitHub и создайте бесплатный проект PostgreSQL в Neon и кластер MongoDB Atlas.
2. В Render создайте Blueprint из репозитория. Добавьте в переменные API `DATABASE_URL` (строка Neon с `sslmode=require`), `MONGO_URI` (строка Atlas) и `CLIENT_URL` (публичный origin фронтенда, без завершающего `/`). Render сгенерирует `JWT_SECRET`.
3. В Vercel импортируйте этот репозиторий, задайте Root Directory `client` и переменную `VITE_API_URL` равной публичному URL API Render.
4. После первого деплоя добавьте точный URL Vercel в `CLIENT_URL` Render, чтобы браузер и Socket.IO могли подключаться с разрешённого адреса.
5. Проверьте `https://<адрес-api>/health`, затем зарегистрируйтесь и создайте тестовую публикацию через сайт. При необходимости загрузите демонстрационные записи командой `npm run seed:attic` из Render Shell.

У бесплатных планов есть ограничения и они могут меняться. Render Free засыпает после периода бездействия (первый запрос после паузы может ждать запуск) и его локальные файлы не сохраняются; бесплатная PostgreSQL от Render ограничена сроком хранения, поэтому для постоянной учебной демо-ссылки здесь рекомендован Neon. Не загружайте пароли, JWT-секреты и строки подключений в Git.

Поиск книг выполняется сервером через публичный API Open Library. Отдельный API-ключ не нужен; поиск в интерфейсе доступен авторизованным пользователям, а привязанные книги сопровождаются ссылкой на каталог Open Library.

## Docker

Локально весь проект вместе с базами можно запустить через Compose:

```powershell
Copy-Item .env.example .env
# Замените значение JWT_SECRET в .env на длинный случайный секрет.
docker compose up --build
```

Откройте `http://localhost`. При нестандартном URL/порту фронтенда задайте `DOCKER_CLIENT_URL` в `.env`. Запросы браузера к API и Socket.IO идут через Nginx на том же origin, поэтому приложение также работает за временным Cloudflare Quick Tunnel; backend не должен получать внешний `Origin` напрямую. Compose предназначен для локального запуска, а не для бесплатного публичного хостинга.
