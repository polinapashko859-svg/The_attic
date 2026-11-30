# REST API The Attic

Базовый адрес: `http://localhost:3000/api/v1`. Данные API хранятся во временных
массивах в памяти процесса: после перезапуска сервера они очищаются. API
предназначен для практического занятия и работает отдельно от веб-страниц и
существующих маршрутов `/sketches`.

Для JSON-запросов указывайте заголовок `Content-Type: application/json`.
Идентификаторы — положительные целые числа. Для всех трёх ресурсов доступны
одинаковые операции:

| Метод | URL | Описание | Успешный ответ |
|---|---|---|---|
| GET | `/resource` | Получить все ресурсы | `200`, массив JSON |
| GET | `/resource/:id` | Получить ресурс по ID | `200`, объект JSON |
| POST | `/resource` | Создать ресурс | `201`, созданный объект и заголовок `Location` |
| PUT | `/resource/:id` | Полностью заменить ресурс | `200`, обновлённый объект |
| PATCH | `/resource/:id` | Изменить переданные поля | `200`, обновлённый объект |
| DELETE | `/resource/:id` | Удалить ресурс | `204`, пустое тело |

`resource` — один из `sketches`, `comments`, `messages`. Для `PUT` передаются
все обязательные поля ресурса; для `PATCH` — одно или более изменяемых полей.
Неизвестные поля отклоняются. `imageUrl` у наброска необязателен: можно
передать `null` или пустую строку, чтобы очистить ссылку. При удалении
наброска связанные комментарии также удаляются.

## Ресурсы и поля

| Ресурс | Обязательные поля и ограничения |
|---|---|
| `sketches` | `title` (строка 3–50), `author` (2–30), `content` (5–500), `paperType` (`parchment`, `kraft`, `linen`, `pressed-flower`); необязательное `imageUrl` — HTTP(S)-ссылка до 2048 символов |
| `comments` | `author` (строка 2–30), `text` (1–500), `sketchId` (положительное целое число существующего наброска) |
| `messages` | `fromUser` и `toUser` (строки 1–30), `messageText` (1–1000) |

## Примеры запросов и ответов

### Наброски

Создание:

```http
POST /api/v1/sketches
Content-Type: application/json
```

```json
{
  "title": "Осенний вечер",
  "author": "Анна",
  "content": "Листья тихо кружились над старым городом.",
  "paperType": "kraft",
  "imageUrl": "https://example.com/autumn.jpg"
}
```

Ответ `201 Created`:

```json
{
  "id": 1,
  "title": "Осенний вечер",
  "author": "Анна",
  "content": "Листья тихо кружились над старым городом.",
  "paperType": "kraft",
  "imageUrl": "https://example.com/autumn.jpg"
}
```

Заголовок ответа: `Location: /api/v1/sketches/1`.

### Комментарии

```http
POST /api/v1/comments
Content-Type: application/json
```

```json
{
  "author": "Ирина",
  "text": "Очень атмосферно!",
  "sketchId": 1
}
```

Ответ `201 Created`:

```json
{
  "id": 1,
  "author": "Ирина",
  "text": "Очень атмосферно!",
  "sketchId": 1
}
```

### Сообщения

```http
POST /api/v1/messages
Content-Type: application/json
```

```json
{
  "fromUser": "Анна",
  "toUser": "Ирина",
  "messageText": "Спасибо за отзыв!"
}
```

Ответ `201 Created`:

```json
{
  "id": 1,
  "fromUser": "Анна",
  "toUser": "Ирина",
  "messageText": "Спасибо за отзыв!"
}
```

### Получение, изменение и удаление

Примеры URL для наброска с ID `1`:

```http
GET    /api/v1/sketches
GET    /api/v1/sketches/1
PUT    /api/v1/sketches/1
PATCH  /api/v1/sketches/1
DELETE /api/v1/sketches/1
```

Для полного `PUT` передайте объект с теми же обязательными полями, что и при
создании. Пример частичного обновления:

```http
PATCH /api/v1/sketches/1
Content-Type: application/json
```

```json
{ "title": "Тихий осенний вечер" }
```

Все операции доступны также для `/comments/:id` и `/messages/:id`. Списки
возвращаются как JSON-массивы, например `GET /api/v1/sketches`:

```json
[
  {
    "id": 1,
    "title": "Осенний вечер",
    "author": "Анна",
    "content": "Листья тихо кружились над старым городом.",
    "paperType": "kraft",
    "imageUrl": "https://example.com/autumn.jpg"
  }
]
```

## Ошибки и статус-коды

| Код | Когда возвращается |
|---|---|
| `200 OK` | Успешное получение или изменение |
| `201 Created` | Ресурс создан |
| `204 No Content` | Ресурс удалён |
| `400 Bad Request` | Некорректное тело, неподдерживаемое поле или ошибка валидации |
| `404 Not Found` | Ресурс или маршрут не найден |
| `413 Payload Too Large` | Превышен допустимый размер тела запроса |
| `500 Internal Server Error` | Непредвиденная ошибка сервера |

Формат ошибки единый:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Поле \"title\" обязательно.",
    "details": { "field": "title" }
  }
}
```

`details` может отсутствовать, если ошибка не относится к конкретному полю.
Для примера: неизвестный ID возвращает `404` с кодом `NOT_FOUND`.

## Запуск и проверка

```sh
npm run dev
```

Проверить API можно в Postman/Insomnia, отправляя запросы на
`http://localhost:3000/api/v1`. Автоматические проверки запускаются командой:

```sh
npm test
```
