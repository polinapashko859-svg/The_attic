# Документация API The Attic

Базовый адрес локального API: `http://127.0.0.1:3000`. После публикации замените его на URL сервиса Render.

Для защищённых маршрутов передавайте JWT:

```http
Authorization: Bearer <JWT>
Content-Type: application/json
```

Успешные ответы возвращаются в JSON. Основные статусы: `200` — успех, `201` — создан ресурс, `400` — неверные данные, `401` — требуется вход или токен недействителен, `403` — недостаточно прав, `404` — ресурс не найден, `500` — внутренняя ошибка, `503` — одна из баз недоступна.

## Состояние сервиса

### `GET /health`

Проверяет доступность PostgreSQL и MongoDB. При успешном ответе:

```json
{ "status": "ok" }
```

Если база недоступна, сервер отвечает `503`:

```json
{ "status": "unhealthy" }
```

## Аутентификация и профили

### `POST /auth/register`

Создаёт учётную запись. Роль всегда назначается сервером как `user`.

Запрос:

```json
{
  "name": "Анна",
  "email": "anna@example.com",
  "password": "example-password"
}
```

Успешный ответ `201` содержит пользователя без хеша пароля. Повторный email отклоняется. Для защиты от перебора на регистрацию и вход действует ограничение частоты запросов.

### `POST /auth/login`

Запрос:

```json
{ "email": "anna@example.com", "password": "example-password" }
```

Успешный ответ `200`:

```json
{
  "token": "<JWT>",
  "user": {
    "id": 12,
    "email": "anna@example.com",
    "name": "Анна",
    "role": "user"
  }
}
```

### `GET /auth/profile` — JWT

Возвращает данные текущего пользователя и его публикации.

### `PATCH /auth/profile` — JWT

Обновляет имя, email, описание и URL аватара:

```json
{
  "name": "Анна",
  "email": "anna@example.com",
  "bio": "Пишу истории и рисую.",
  "avatarUrl": "https://example.com/avatar.png"
}
```

### `GET /auth/users/:id`

Возвращает публичный профиль и его публикации. Email и хеш пароля не раскрываются.

### `GET /auth/contacts` — JWT

Возвращает список доступных собеседников.

### `DELETE /auth/contacts/:id` — JWT

Убирает пользователя из личного списка собеседников; история переписки не удаляется.

### `POST /auth/contacts/:id/restore` — JWT

Возвращает пользователя в список собеседников.

### `GET /auth/admin/users` — JWT администратора

Возвращает список пользователей без хешей паролей.

### `DELETE /auth/users/:id` — JWT администратора

Удаляет учётную запись.

## Публикации и лента

Основная модель публикаций хранится в PostgreSQL.

### `GET /sketches`

Возвращает страницу публикаций. Допускает необязательный JWT, чтобы заполнить `likedByMe`.

Параметры запроса:

| Параметр | Значение по умолчанию | Описание |
|---|---:|---|
| `page` | `1` | Номер страницы, начиная с 1 |
| `limit` | `12` | Записей на странице, от 1 до 50 |
| `search` | — | Поиск по заголовку, тексту и автору; максимум 100 символов |
| `paperType` | — | `parchment`, `kraft`, `linen` или `pressed-flower` |
| `sort` | `newest` | `newest`, `oldest` или `readingTime` |

Пример: `GET /sketches?page=2&limit=12&search=лето&sort=newest`.

Ответ:

```json
{
  "items": [
    {
      "id": 42,
      "title": "Летний вечер",
      "content": "Текст публикации...",
      "author": "Анна",
      "paperType": "parchment",
      "readingTime": 1,
      "imageUrl": null,
      "userId": 12,
      "likesCount": 3,
      "likedByMe": true
    }
  ],
  "pagination": {
    "page": 2,
    "limit": 12,
    "total": 25,
    "totalPages": 3
  }
}
```

### `GET /sketches/:id`

Возвращает публикацию с публичными данными автора и числом лайков. Необязательный JWT позволяет узнать `likedByMe`.

### `POST /sketches` — JWT

Создаёт публикацию; автор берётся из учётной записи, время чтения рассчитывается сервером.

```json
{
  "title": "Летний вечер",
  "content": "Текст публикации длиной не менее десяти символов.",
  "paperType": "parchment",
  "imageUrl": null
}
```

Успешный ответ: `201 Created` и созданная запись.

### `PUT /sketches/:id` — JWT владельца или администратора

Обновляет публикацию. Передавайте `title` и `content`, а также обновляемые `paperType` и `imageUrl`.

### `DELETE /sketches/:id` — JWT владельца или администратора

Удаляет публикацию и связанные лайки.

### `PUT /sketches/:id/like` — JWT

Ставит лайк. Операция идемпотентна: повторный запрос не создаёт дубликат.

```json
{ "likedByMe": true, "likesCount": 4 }
```

### `DELETE /sketches/:id/like` — JWT

Убирает свой лайк; повторный запрос также безопасен:

```json
{ "likedByMe": false, "likesCount": 3 }
```

### `GET /inspiration/books?q=...` — JWT

Ищет книги во внешнем каталоге Open Library. Запрос должен содержать от 2 до 80 символов. Сервер возвращает не более 8 результатов, кэширует поиски на 5 минут и ограничивает частоту запросов до 30 за 15 минут на IP.

Пример: `GET /inspiration/books?q=Мастер%20и%20Маргарита`.

Ответ `200`:

```json
{
  "query": "Мастер и Маргарита",
  "total": 1,
  "books": [
    {
      "key": "/works/OL123W",
      "title": "Мастер и Маргарита",
      "authors": ["Михаил Булгаков"],
      "firstPublishYear": 1967,
      "coverId": 123456,
      "url": "https://openlibrary.org/works/OL123W",
      "coverUrl": "https://covers.openlibrary.org/b/id/123456-M.jpg?default=false"
    }
  ]
}
```

Для создания публикации можно передать выбранный объект `books[n]` как `inspirationBook` в `POST /sketches`. Сервер повторно проверяет идентификатор и метаданные, а ссылки на страницу книги и обложку формирует самостоятельно. Чтобы убрать привязанную книгу, отправьте `inspirationBook: null`. В публикации и на её странице отображается ссылка-атрибуция на Open Library.

При некорректном поисковом запросе возвращается `400`, при тайм-ауте Open Library — `504`, при ошибке внешнего сервиса — `502`.

## Дополнительные маршруты MongoDB

`/api/mongo/sketches` — отдельный учебный CRUD для MongoDB/Mongoose. Основная лента сайта использует PostgreSQL-маршруты выше. Список и просмотр Mongo-публикаций открыты для чтения; создание, редактирование, удаление и комментарии требуют JWT. Изменять публикацию может её автор или администратор; комментарий может изменить его автор или администратор.

- `GET /api/mongo/sketches`
- `GET /api/mongo/sketches/:id`
- `POST /api/mongo/sketches` — JWT
- `PUT /api/mongo/sketches/:id` — JWT владельца или администратора
- `DELETE /api/mongo/sketches/:id` — JWT владельца или администратора
- `POST /api/mongo/sketches/:id/comments` — JWT
- `PUT /api/mongo/sketches/:id/comments/:commentId` — JWT автора комментария или администратора

## События Socket.IO

Клиент подключается к origin API. Для личных сообщений передаётся JWT в `auth.token`; обсуждения публикаций разрешают гостевое чтение, но отправка сообщений требует входа.

Обсуждение публикации:

- Клиент → сервер: `sketch:join` с `{ "sketchId": 42 }`.
- Клиент → сервер: `sketch:message` с `{ "content": "Сообщение" }` и callback подтверждения.
- Сервер → клиент: `sketch:history`, `sketch:message`, `sketch:presence`, `sketch:user-joined`, `sketch:user-left`, `sketch:error`.

Личные сообщения:

- Клиент → сервер: `direct:join` с `{ "recipientId": 12 }`.
- Клиент → сервер: `direct:message` с `{ "recipientId": 12, "content": "Привет!" }` и callback подтверждения.
- Сервер → клиент: `direct:history`, `direct:message`, `direct:error`.

История сообщений ограничена последними 100 сообщениями; длина сообщения — не более 2000 символов.

## Проверка через curl

```sh
curl "http://127.0.0.1:3000/sketches?page=1&limit=5"
curl -X POST "http://127.0.0.1:3000/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"anna@example.com\",\"password\":\"example-password\"}"
curl -X PUT "http://127.0.0.1:3000/sketches/42/like" \
  -H "Authorization: Bearer <JWT>"
```
