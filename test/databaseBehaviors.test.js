const assert = require('node:assert/strict');
const test = require('node:test');
const Sequelize = require('sequelize');
const { sequelize, Sketch, Comment, Message } = require('../models');
const sketchController = require('../controllers/sketchController');
const createCommentHandler = require('../controllers/commentController');
const limits = require('../config/limits.json');

const validSketch = {
    title: 'Осенний вечер',
    author: 'Анна',
    content: 'Листья кружились над старым городом.',
    paperType: 'kraft',
    imageUrl: null,
    warmth: 1
};

const validateModel = async (model, values) => model.build(values).validate();

test('database models reject strings longer than their column limits', async () => {
    await assert.rejects(validateModel(Sketch, {
        ...validSketch,
        title: 'x'.repeat(limits.title.maxLength + 1)
    }), Sequelize.ValidationError);
    await assert.rejects(validateModel(Sketch, {
        ...validSketch,
        content: 'x'.repeat(limits.content.maxLength + 1)
    }), Sequelize.ValidationError);
    await assert.rejects(validateModel(Comment, {
        author: 'Ирина',
        text: 'x'.repeat(limits.commentText.maxLength + 1),
        sketchId: 1
    }), Sequelize.ValidationError);
    await assert.rejects(validateModel(Message, {
        fromUser: 'Анна',
        toUser: 'Ирина',
        messageText: 'x'.repeat(limits.messageText.maxLength + 1)
    }), Sequelize.ValidationError);
});

test('database-backed PATCH locks the row and preserves fields omitted by the client', async () => {
    const originalTransaction = sequelize.transaction;
    const originalFindByPk = Sketch.findByPk;
    const stored = { ...validSketch, id: 7 };
    const transaction = { LOCK: { UPDATE: 'UPDATE' } };
    let updateOptions;
    const instance = {
        ...stored,
        get: () => ({ ...stored }),
        update: async (values, options) => {
            updateOptions = options;
            Object.assign(stored, values);
            Object.assign(instance, stored);
            return instance;
        }
    };

    sequelize.transaction = (callback) => callback(transaction);
    Sketch.findByPk = async (id, options) => {
        assert.equal(id, 7);
        assert.equal(options.transaction, transaction);
        assert.equal(options.lock, transaction.LOCK.UPDATE);
        return instance;
    };

    try {
        const res = {
            statusCode: null,
            body: null,
            status(code) { this.statusCode = code; return this; },
            json(body) { this.body = body; return this; }
        };
        let nextError;

        await sketchController.patchSketch({
            params: { id: '7' },
            body: { title: 'Новое название' }
        }, res, (error) => { nextError = error; });

        assert.equal(nextError, undefined);
        assert.equal(res.statusCode, null);
        assert.equal(res.body.title, 'Новое название');
        assert.equal(res.body.content, validSketch.content);
        assert.equal(updateOptions.transaction, transaction);
    } finally {
        sequelize.transaction = originalTransaction;
        Sketch.findByPk = originalFindByPk;
    }
});

test('database-backed PATCH rejects empty or invalid bodies without writing', async () => {
    const res = {
        statusCode: null,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }
    };
    let nextError;

    await sketchController.patchSketch({
        params: { id: '7' },
        body: {}
    }, res, (error) => { nextError = error; });

    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /хотя бы одно поле/);
    assert.equal(nextError, undefined);
});

test('database-backed DELETE locks the row and returns 204 or 404', async () => {
    const originalTransaction = sequelize.transaction;
    const originalFindByPk = Sketch.findByPk;
    const transaction = { LOCK: { UPDATE: 'UPDATE' } };
    let destroyed = false;

    sequelize.transaction = (callback) => callback(transaction);
    Sketch.findByPk = async (id, options) => {
        assert.equal(options.transaction, transaction);
        assert.equal(options.lock, transaction.LOCK.UPDATE);
        return id === 8 ? {
            destroy: async (destroyOptions) => {
                assert.equal(destroyOptions.transaction, transaction);
                destroyed = true;
            }
        } : null;
    };

    try {
        const success = {
            statusCode: null,
            status(code) { this.statusCode = code; return this; },
            end() { this.ended = true; return this; },
            json(body) { this.body = body; return this; }
        };
        await sketchController.deleteSketch({ params: { id: '8' } }, success, assert.fail);
        assert.equal(destroyed, true);
        assert.equal(success.statusCode, 204);
        assert.equal(success.ended, true);

        const missing = {
            statusCode: null,
            status(code) { this.statusCode = code; return this; },
            json(body) { this.body = body; return this; }
        };
        await sketchController.deleteSketch({ params: { id: '9' } }, missing, assert.fail);
        assert.equal(missing.statusCode, 404);
    } finally {
        sequelize.transaction = originalTransaction;
        Sketch.findByPk = originalFindByPk;
    }
});

test('comment creation checks and locks the parent inside the insert transaction', async () => {
    const transaction = { LOCK: { UPDATE: 'UPDATE' } };
    let parentExists = true;
    let inserted = false;
    const handler = createCommentHandler({
        sequelize: {
            transaction: (callback) => callback(transaction)
        },
        Sketch: {
            findByPk: async (id, options) => {
                assert.equal(id, 12);
                assert.equal(options.transaction, transaction);
                assert.equal(options.lock, transaction.LOCK.UPDATE);
                return parentExists ? { id } : null;
            }
        },
        Comment: {
            create: async () => { inserted = true; }
        },
        limits,
        validateText: (value, rule) => value.length < rule.minLength ? rule.errorMessage : null,
        withDisplayData: (record) => record
    });
    let redirect;
    const success = {
        redirect(url) { redirect = url; }
    };

    await handler({
        params: { id: '12' },
        body: { commentAuthor: 'Анна', commentText: 'Отличная история' }
    }, success, assert.fail);

    assert.equal(inserted, true);
    assert.equal(redirect, '/item/12#comments');

    parentExists = false;
    inserted = false;
    let nextCalled = false;
    await handler({
        params: { id: '12' },
        body: { commentAuthor: 'Анна', commentText: 'Отличная история' }
    }, {}, () => { nextCalled = true; });
    assert.equal(nextCalled, true);
    assert.equal(inserted, false);
});

test('comment creation turns a foreign-key race into the normal not-found path', async () => {
    const handler = createCommentHandler({
        sequelize: {
            transaction: async (callback) => callback({ LOCK: { UPDATE: 'UPDATE' } })
        },
        Sketch: {
            findByPk: async () => ({ id: 12 })
        },
        Comment: {
            create: async () => {
                const error = new Error('Foreign key violation');
                error.name = 'SequelizeForeignKeyConstraintError';
                throw error;
            }
        },
        limits,
        validateText: () => null,
        withDisplayData: (record) => record
    });
    let nextCalled = false;

    await handler({
        params: { id: '12' },
        body: { commentAuthor: 'Анна', commentText: 'Отличная история' }
    }, {}, () => { nextCalled = true; });

    assert.equal(nextCalled, true);
});
