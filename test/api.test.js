const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const test = require('node:test');
const createApiRouter = require('../routes/api');

const startApiServer = async (t) => {
    const app = express();
    app.use(express.json());
    app.use('/api/v1', createApiRouter());

    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    t.after(() => new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
    }));

    return server.address().port;
};

const request = (port, method, path, body) => new Promise((resolve, reject) => {
    const payload = body === undefined ? null : Buffer.from(JSON.stringify(body));
    const req = http.request({
        host: '127.0.0.1',
        port,
        method,
        path,
        headers: payload ? {
            'Content-Type': 'application/json',
            'Content-Length': payload.length
        } : {}
    }, (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
            const text = Buffer.concat(chunks).toString('utf8');
            resolve({
                status: res.statusCode,
                headers: res.headers,
                body: text ? JSON.parse(text) : null
            });
        });
    });
    req.on('error', reject);
    if (payload) {
        req.write(payload);
    }
    req.end();
});

test('sketches support list, detail, create, replace, patch and delete', async (t) => {
    const port = await startApiServer(t);
    const sketch = {
        title: 'Осенний вечер',
        author: 'Анна',
        content: 'Листья кружились над старым городом.',
        paperType: 'kraft',
        imageUrl: null
    };

    const created = await request(port, 'POST', '/api/v1/sketches', sketch);
    assert.equal(created.status, 201);
    assert.equal(created.body.id, 1);
    assert.equal(created.headers.location, '/api/v1/sketches/1');
    assert.deepEqual((await request(port, 'GET', '/api/v1/sketches')).body, [created.body]);
    assert.equal((await request(port, 'GET', '/api/v1/sketches/1')).body.title, sketch.title);

    const replacement = { ...sketch, title: 'Переписанный вечер' };
    assert.equal((await request(port, 'PUT', '/api/v1/sketches/1', replacement)).body.title,
        replacement.title);
    assert.equal((await request(port, 'PATCH', '/api/v1/sketches/1', {
        author: 'Мария'
    })).body.author, 'Мария');
    assert.equal((await request(port, 'DELETE', '/api/v1/sketches/1')).status, 204);
    assert.equal((await request(port, 'GET', '/api/v1/sketches/1')).status, 404);
});

test('comments validate their sketch relation and support CRUD', async (t) => {
    const port = await startApiServer(t);
    const invalidComment = await request(port, 'POST', '/api/v1/comments', {
        author: 'Ирина',
        text: 'Хорошо!',
        sketchId: 99
    });
    assert.equal(invalidComment.status, 400);
    assert.equal(invalidComment.body.error.code, 'VALIDATION_ERROR');
    assert.equal(invalidComment.body.error.details.field, 'sketchId');

    const sketch = await request(port, 'POST', '/api/v1/sketches', {
        title: 'Лесная тропа',
        author: 'Анна',
        content: 'Тропинка терялась среди высоких сосен.',
        paperType: 'linen'
    });
    const comment = {
        author: 'Ирина',
        text: 'Очень атмосферно!',
        sketchId: sketch.body.id
    };
    const created = await request(port, 'POST', '/api/v1/comments', comment);
    assert.equal(created.status, 201);
    assert.equal((await request(port, 'GET', '/api/v1/comments/1')).body.text, comment.text);
    assert.equal((await request(port, 'PUT', '/api/v1/comments/1', {
        ...comment,
        text: 'Красиво написано!'
    })).body.text, 'Красиво написано!');
    assert.equal((await request(port, 'PATCH', '/api/v1/comments/1', {
        author: 'Елена'
    })).body.author, 'Елена');
    assert.equal((await request(port, 'DELETE', '/api/v1/comments/1')).status, 204);
});

test('messages support CRUD and invalid input has a consistent error response', async (t) => {
    const port = await startApiServer(t);
    const message = {
        fromUser: 'Анна',
        toUser: 'Ирина',
        messageText: 'Спасибо за отзыв!'
    };
    const invalid = await request(port, 'POST', '/api/v1/messages', {
        ...message,
        unsupported: true
    });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.body.error.code, 'VALIDATION_ERROR');

    const created = await request(port, 'POST', '/api/v1/messages', message);
    assert.equal(created.status, 201);
    assert.equal((await request(port, 'GET', '/api/v1/messages')).body.length, 1);
    assert.equal((await request(port, 'PUT', '/api/v1/messages/1', {
        ...message,
        messageText: 'Новое сообщение'
    })).body.messageText, 'Новое сообщение');
    assert.equal((await request(port, 'PATCH', '/api/v1/messages/1', {
        toUser: 'Мария'
    })).body.toUser, 'Мария');
    assert.equal((await request(port, 'DELETE', '/api/v1/messages/1')).status, 204);
    assert.equal((await request(port, 'GET', '/api/v1/not-a-resource')).body.error.code,
        'NOT_FOUND');
});

test('deleting a sketch also removes its comments', async (t) => {
    const port = await startApiServer(t);
    await request(port, 'POST', '/api/v1/sketches', {
        title: 'Старая башня',
        author: 'Анна',
        content: 'Каменная башня возвышалась над рекой.',
        paperType: 'parchment'
    });
    await request(port, 'POST', '/api/v1/comments', {
        author: 'Ирина',
        text: 'Замечательная история.',
        sketchId: 1
    });

    assert.equal((await request(port, 'DELETE', '/api/v1/sketches/1')).status, 204);
    assert.deepEqual((await request(port, 'GET', '/api/v1/comments')).body, []);
});
