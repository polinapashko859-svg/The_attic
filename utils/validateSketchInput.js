const PAPER_TYPES = new Set(['parchment', 'kraft', 'linen', 'pressed-flower']);
const TITLE_MIN_LENGTH = 3;
const TITLE_MAX_LENGTH = 100;
const CONTENT_MIN_LENGTH = 10;
const CONTENT_MAX_LENGTH = 10000;
const IMAGE_URL_MAX_LENGTH = 2048;
const BOOK_KEY_PATTERN = /^\/works\/OL\d+W$/;

function validateInspirationBook(book) {
    if (book === null) return { value: null };
    if (!book || typeof book !== 'object' || Array.isArray(book)) {
        return { error: 'Данные книги для вдохновения имеют неверный формат.' };
    }

    const key = typeof book.key === 'string' ? book.key.trim() : '';
    const title = typeof book.title === 'string' ? book.title.trim() : '';
    if (!BOOK_KEY_PATTERN.test(key) || !title || title.length > 200) {
        return { error: 'Укажите корректную книгу из Open Library.' };
    }

    if (
        book.authors !== undefined
        && (!Array.isArray(book.authors)
            || book.authors.length > 3
            || book.authors.some((author) => typeof author !== 'string' || !author.trim() || author.length > 100))
    ) {
        return { error: 'Список авторов книги имеет неверный формат.' };
    }

    const firstPublishYear = book.firstPublishYear === undefined || book.firstPublishYear === null
        ? null
        : book.firstPublishYear;
    if (
        firstPublishYear !== null
        && (!Number.isSafeInteger(firstPublishYear) || firstPublishYear < 1000 || firstPublishYear > 3000)
    ) {
        return { error: 'Год публикации книги указан неверно.' };
    }

    const coverId = book.coverId === undefined || book.coverId === null ? null : book.coverId;
    if (coverId !== null && (!Number.isSafeInteger(coverId) || coverId < 1)) {
        return { error: 'Идентификатор обложки указан неверно.' };
    }

    return {
        value: {
            key,
            title,
            authors: (book.authors || []).map((author) => author.trim()),
            firstPublishYear,
            coverId,
            url: `https://openlibrary.org${key}`,
            coverUrl: coverId
                ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg?default=false`
                : null
        }
    };
}

function validateSketchInput(body, { partial = false } = {}) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return { error: 'Передайте данные публикации в формате JSON-объекта.' };
    }

    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const content = typeof body.content === 'string' ? body.content.trim() : '';

    if (title.length < TITLE_MIN_LENGTH || title.length > TITLE_MAX_LENGTH) {
        return { error: `Заголовок должен содержать от ${TITLE_MIN_LENGTH} до ${TITLE_MAX_LENGTH} символов.` };
    }
    if (content.length < CONTENT_MIN_LENGTH || content.length > CONTENT_MAX_LENGTH) {
        return { error: `Текст должен содержать от ${CONTENT_MIN_LENGTH} до ${CONTENT_MAX_LENGTH} символов.` };
    }

    let paperType = body.paperType;
    if (paperType === undefined && !partial) paperType = 'parchment';
    if (paperType !== undefined && !PAPER_TYPES.has(paperType)) {
        return { error: 'Выберите одну из доступных веток.' };
    }

    let imageUrl;
    if (Object.prototype.hasOwnProperty.call(body, 'imageUrl')) {
        if (body.imageUrl !== null && typeof body.imageUrl !== 'string') {
            return { error: 'Ссылка на изображение должна быть текстом.' };
        }

        imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : null;
        if (imageUrl === '') imageUrl = null;
        if (imageUrl && imageUrl.length > IMAGE_URL_MAX_LENGTH) {
            return { error: `Ссылка на изображение не должна превышать ${IMAGE_URL_MAX_LENGTH} символов.` };
        }
        if (imageUrl) {
            try {
                const parsedUrl = new URL(imageUrl);
                if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
                    return { error: 'Ссылка на изображение должна начинаться с http:// или https://.' };
                }
            } catch {
                return { error: 'Введите корректную ссылку на изображение.' };
            }
        }
    } else if (!partial) {
        imageUrl = null;
    }

    let inspirationBook;
    if (Object.prototype.hasOwnProperty.call(body, 'inspirationBook')) {
        const validation = validateInspirationBook(body.inspirationBook);
        if (validation.error) return validation;
        inspirationBook = validation.value;
    } else if (!partial) {
        inspirationBook = null;
    }

    const readingTime = Math.max(1, Math.ceil(content.split(/\s+/).length / 150));

    return {
        value: {
            title,
            content,
            paperType,
            imageUrl,
            inspirationBook,
            readingTime
        }
    };
}

module.exports = validateSketchInput;
