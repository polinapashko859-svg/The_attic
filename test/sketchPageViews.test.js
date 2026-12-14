const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const ejs = require('ejs');

const render = (file, locals) => new Promise((resolve, reject) => {
    ejs.renderFile(path.join(__dirname, '..', 'views', file), locals, (error, html) => {
        if (error) {
            reject(error);
        } else {
            resolve(html);
        }
    });
});

test('shared add view renders an edit form with values and management warning', async () => {
    const html = await render('add.ejs', {
        title: 'Редактировать публикацию',
        pageHeading: 'Редактирование публикации',
        formAction: '/item/5/edit',
        cancelUrl: '/item/5',
        submitLabel: 'Сохранить изменения',
        error: null,
        formData: {
            id: 5,
            title: 'Старая история',
            author: 'Анна',
            content: 'Текст истории для проверки формы редактирования.',
            paperType: 'kraft',
            imageUrl: null
        },
        originalSnapshot: {
            title: 'Старая история',
            author: 'Анна',
            content: 'Текст истории для проверки формы редактирования.',
            paperType: 'kraft',
            imageUrl: ''
        },
        readingSpeedWpm: 200,
        currentPath: '/item/5/edit',
        user: { name: 'Локальный пользователь' },
        canManageSketches: true
    });

    assert.match(html, /action="\/item\/5\/edit"/);
    assert.match(html, /value="Старая история"/);
    assert.match(html, /name="originalTitle" value="Старая история"/);
    assert.match(html, /Сохранить изменения/);
    assert.match(html, /Локальный учебный режим/i);
});

test('conflict view shows competing values and offers copy or guarded overwrite', async () => {
    const html = await render('edit-conflict.ejs', {
        title: 'Конфликт изменений',
        id: 5,
        fields: [{
            label: 'Заголовок',
            original: 'Старый заголовок',
            current: 'Новый заголовок',
            draft: 'Мой заголовок'
        }],
        draft: {
            title: 'Мой заголовок',
            author: 'Анна',
            content: 'Мой текст публикации.',
            paperType: 'kraft',
            imageUrl: null
        },
        currentSnapshot: {
            title: 'Новый заголовок',
            author: 'Анна',
            content: 'Исходный текст публикации.',
            paperType: 'kraft',
            imageUrl: ''
        },
        mergeSnapshot: {
            title: 'Старый заголовок',
            author: 'Анна',
            content: 'Исходный текст публикации.',
            paperType: 'kraft',
            imageUrl: ''
        },
        mergeConflictLabels: ['Заголовок'],
        currentPath: '/item/5/edit',
        user: { name: 'Локальный пользователь' },
        canManageSketches: true
    });

    assert.match(html, /\/item\/5\/conflict\/copy/);
    assert.match(html, /\/item\/5\/conflict\/merge/);
    assert.match(html, /\/item\/5\/conflict\/overwrite/);
    assert.match(html, /Старый заголовок/);
    assert.match(html, /Новый заголовок/);
    assert.match(html, /Мой заголовок/);
    assert.match(html, /Сохранить только мои изменения/);
    assert.match(html, /оба пользователя/);
});

test('feed and detail views render local edit and delete controls', async () => {
    const item = {
        id: 5,
        title: 'Старая история',
        author: 'Анна',
        content: 'Текст истории.',
        paperTypeClass: 'kraft',
        paperTypeLabel: 'Крафт',
        createdAtLabel: '11.12.26',
        readingMinutes: 1,
        warmth: 1,
        imageUrl: null,
        comments: []
    };
    const common = {
        currentPath: '/',
        user: { name: 'Локальный пользователь' },
        canManageSketches: true
    };
    const feed = await render('index.ejs', {
        ...common,
        title: 'Лента',
        items: [item]
    });
    const detail = await render('item.ejs', {
        ...common,
        title: item.title,
        item
    });

    for (const html of [feed, detail]) {
        assert.match(html, /\/item\/5\/edit/);
        assert.match(html, /\/item\/5\/delete/);
        assert.match(html, /confirm\(/);
    }
});
