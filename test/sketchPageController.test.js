const assert = require('node:assert/strict');
const test = require('node:test');
const limits = require('../config/limits.json');
const sketchController = require('../controllers/sketchController');
const createSketchPageController = require('../controllers/sketchPageController');

const existingSketch = {
    id: 5,
    title: 'Старая история',
    author: 'Анна',
    content: 'Текст старой публикации для проверки.',
    paperType: 'kraft',
    imageUrl: null,
    warmth: 1
};

const createController = ({ sketch = { ...existingSketch }, found = true } = {}) => {
    const transaction = { LOCK: { UPDATE: 'UPDATE' } };
    const state = {
        sketch,
        updateCalls: [],
        createCalls: [],
        destroyCalls: 0,
        transaction
    };
    const instance = {
        get: () => ({ ...state.sketch }),
        update: async (values, options) => {
            state.updateCalls.push({ values, options });
            Object.assign(state.sketch, values);
            return instance;
        },
        destroy: async (options) => {
            state.destroyCalls += 1;
            assert.equal(options.transaction, transaction);
        }
    };
    const controller = createSketchPageController({
        sequelize: {
            transaction: (callback) => callback(transaction)
        },
        Sketch: {
            create: async (values) => {
                state.createCalls.push(values);
                return { id: 12, ...values };
            },
            findByPk: async (id, options = {}) => {
                state.lastFind = { id, options };
                return found ? instance : null;
            }
        },
        limits,
        validateSketchInput: sketchController.validateSketchInput,
        calculateReadingTime: sketchController.calculateReadingTime
    });
    return { controller, state };
};

const createResponse = () => ({
    statusCode: null,
    rendered: null,
    redirected: null,
    status(code) {
        this.statusCode = code;
        return this;
    },
    render(view, locals) {
        this.rendered = { view, locals };
        return this;
    },
    redirect(url) {
        this.redirected = url;
        return this;
    }
});

const formBody = (overrides = {}) => ({
    title: existingSketch.title,
    author: existingSketch.author,
    content: existingSketch.content,
    paperType: existingSketch.paperType,
    imageUrl: '',
    originalTitle: existingSketch.title,
    originalAuthor: existingSketch.author,
    originalContent: existingSketch.content,
    originalPaperType: existingSketch.paperType,
    originalImageUrl: '',
    ...overrides
});

test('website edit form loads an existing sketch', async () => {
    const { controller, state } = createController();
    const res = createResponse();

    await controller.editForm({ params: { id: '5' } }, res, assert.fail);

    assert.equal(state.lastFind.id, 5);
    assert.equal(res.statusCode, 200);
    assert.equal(res.rendered.view, 'add');
    assert.equal(res.rendered.locals.formData.title, existingSketch.title);
    assert.equal(res.rendered.locals.formAction, '/item/5/edit');
});

test('website edit saves validated form fields under a row lock', async () => {
    const { controller, state } = createController();
    const res = createResponse();

    await controller.updateFromForm({
        params: { id: '5' },
        body: formBody({ title: 'Новое название' })
    }, res, assert.fail);

    assert.equal(state.lastFind.options.lock, state.transaction.LOCK.UPDATE);
    assert.equal(state.updateCalls.length, 1);
    assert.equal(state.updateCalls[0].values.title, 'Новое название');
    assert.equal(state.updateCalls[0].values.content, existingSketch.content);
    assert.equal(state.updateCalls[0].options.transaction, state.transaction);
    assert.equal(res.redirected, '/item/5');
});

test('website edit shows validation errors and does not update invalid data', async () => {
    const { controller, state } = createController();
    const res = createResponse();

    await controller.updateFromForm({
        params: { id: '5' },
        body: formBody({ title: 'x' })
    }, res, assert.fail);

    assert.equal(state.updateCalls.length, 0);
    assert.equal(res.statusCode, 400);
    assert.equal(res.rendered.view, 'add');
    assert.match(res.rendered.locals.error, /от 3 до 50/);
    assert.equal(res.rendered.locals.formData.title, 'x');
    assert.equal(res.rendered.locals.originalSnapshot.title, existingSketch.title);
});

test('stale website edit returns 412 and lists changed fields without overwriting', async () => {
    const changedSketch = { ...existingSketch, title: 'Изменено в первом окне' };
    const { controller, state } = createController({ sketch: changedSketch });
    const res = createResponse();

    await controller.updateFromForm({
        params: { id: '5' },
        body: formBody({ content: 'Мой новый текст, который редактировали во втором окне.' })
    }, res, assert.fail);

    assert.equal(res.statusCode, 412);
    assert.equal(res.rendered.view, 'edit-conflict');
    assert.equal(res.rendered.locals.fields.length, 2);
    assert.deepEqual(res.rendered.locals.fields.map((field) => field.label), ['Заголовок', 'Текст']);
    assert.equal(res.rendered.locals.fields[0].current, 'Изменено в первом окне');
    assert.equal(state.updateCalls.length, 0);
});

test('conflict copy creates a new publication with the draft changes', async () => {
    const { controller, state } = createController();
    const res = createResponse();

    await controller.copyConflict({
        params: { id: '5' },
        body: {
            title: 'Моя копия',
            author: 'Анна',
            content: 'Текст отдельной копии публикации.',
            paperType: 'linen',
            imageUrl: ''
        }
    }, res, assert.fail);

    assert.equal(state.createCalls.length, 1);
    assert.equal(state.createCalls[0].title, 'Моя копия');
    assert.equal(state.createCalls[0].paperType, 'linen');
    assert.equal(res.redirected, '/item/12');
});

test('conflict merge saves disjoint edits without reverting the other user fields', async () => {
    const changedSketch = { ...existingSketch, title: 'Заголовок первого пользователя' };
    const { controller, state } = createController({ sketch: changedSketch });
    const res = createResponse();

    await controller.mergeConflict({
        params: { id: '5' },
        body: formBody({
            author: 'Мария',
            originalTitle: existingSketch.title
        })
    }, res, assert.fail);

    assert.equal(state.sketch.title, 'Заголовок первого пользователя');
    assert.equal(state.sketch.author, 'Мария');
    assert.equal(state.updateCalls.length, 1);
    assert.equal(res.redirected, '/item/5?merged=1&applied=1');
});

test('conflict merge keeps another user value for the same field and applies safe fields', async () => {
    const changedSketch = { ...existingSketch, title: 'Заголовок первого пользователя' };
    const { controller, state } = createController({ sketch: changedSketch });
    const res = createResponse();

    await controller.mergeConflict({
        params: { id: '5' },
        body: formBody({
            title: 'Заголовок второго пользователя',
            author: 'Мария'
        })
    }, res, assert.fail);

    assert.equal(state.sketch.title, 'Заголовок первого пользователя');
    assert.equal(state.sketch.author, 'Мария');
    assert.equal(state.updateCalls.length, 1);
    assert.equal(res.redirected, '/item/5?merged=1&applied=1&skipped=title');
});

test('conflict merge does not overwrite if only the same field changed on both sides', async () => {
    const changedSketch = { ...existingSketch, title: 'Заголовок первого пользователя' };
    const { controller, state } = createController({ sketch: changedSketch });
    const res = createResponse();

    await controller.mergeConflict({
        params: { id: '5' },
        body: formBody({ title: 'Заголовок второго пользователя' })
    }, res, assert.fail);

    assert.equal(state.sketch.title, 'Заголовок первого пользователя');
    assert.equal(state.updateCalls.length, 0);
    assert.equal(res.redirected, '/item/5?merged=1&applied=0&skipped=title');
});

test('conflict overwrite rechecks the displayed version before saving', async () => {
    const changedSketch = { ...existingSketch, title: 'Актуальный заголовок' };
    const { controller, state } = createController({ sketch: changedSketch });
    const originalSnapshot = {
        originalTitle: changedSketch.title,
        originalAuthor: changedSketch.author,
        originalContent: changedSketch.content,
        originalPaperType: changedSketch.paperType,
        originalImageUrl: ''
    };
    const res = createResponse();

    await controller.overwriteConflict({
        params: { id: '5' },
        body: formBody({ ...originalSnapshot, title: 'Перезаписанный заголовок' })
    }, res, assert.fail);

    assert.equal(state.updateCalls.length, 1);
    assert.equal(state.updateCalls[0].values.title, 'Перезаписанный заголовок');
    assert.equal(res.redirected, '/item/5');

    const latestSnapshot = {
        originalTitle: state.sketch.title,
        originalAuthor: state.sketch.author,
        originalContent: state.sketch.content,
        originalPaperType: state.sketch.paperType,
        originalImageUrl: ''
    };
    state.sketch.author = 'Ещё одно изменение';
    const staleOverwrite = createResponse();

    await controller.overwriteConflict({
        params: { id: '5' },
        body: formBody({ ...latestSnapshot, content: 'Мой текст для следующей попытки.' })
    }, staleOverwrite, assert.fail);

    assert.equal(staleOverwrite.statusCode, 412);
    assert.equal(state.updateCalls.length, 1);
    assert.ok(staleOverwrite.rendered.locals.fields.some((field) => field.label === 'Автор'));
});

test('website delete removes the sketch transactionally and redirects to the feed', async () => {
    const { controller, state } = createController();
    const res = createResponse();

    await controller.deleteFromPage({ params: { id: '5' } }, res, assert.fail);

    assert.equal(state.lastFind.options.lock, state.transaction.LOCK.UPDATE);
    assert.equal(state.destroyCalls, 1);
    assert.equal(res.redirected, '/');
});

test('website edit and delete return not-found for missing records', async () => {
    const { controller } = createController({ found: false });
    let editNextCalled = false;
    let deleteNextCalled = false;

    await controller.editForm({ params: { id: '5' } }, createResponse(), () => {
        editNextCalled = true;
    });
    await controller.deleteFromPage({ params: { id: '5' } }, createResponse(), () => {
        deleteNextCalled = true;
    });

    assert.equal(editNextCalled, true);
    assert.equal(deleteNextCalled, true);
});

test('website edit returns not-found if the record was deleted before save', async () => {
    const { controller, state } = createController({ found: false });
    let nextCalled = false;

    await controller.updateFromForm({
        params: { id: '5' },
        body: formBody()
    }, createResponse(), () => {
        nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(state.updateCalls.length, 0);
});
