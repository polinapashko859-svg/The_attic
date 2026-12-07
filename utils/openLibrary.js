const API_URL = 'https://openlibrary.org/search.json';
const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX_ENTRIES = 100;
const RESULT_LIMIT = 8;
const cache = new Map();

class OpenLibraryError extends Error {
    constructor(message) {
        super(message);
        this.name = 'OpenLibraryError';
    }
}

function normalizeBook(document) {
    if (
        !document
        || typeof document.key !== 'string'
        || !/^\/works\/OL\d+W$/.test(document.key)
        || typeof document.title !== 'string'
    ) {
        return null;
    }

    const title = document.title.trim().slice(0, 200);
    if (!title) return null;

    const authors = Array.isArray(document.author_name)
        ? document.author_name
            .filter((author) => typeof author === 'string' && author.trim())
            .map((author) => author.trim().slice(0, 100))
            .slice(0, 3)
        : [];
    const firstPublishYear = Number.isSafeInteger(document.first_publish_year)
        ? document.first_publish_year
        : null;
    const coverId = Number.isSafeInteger(document.cover_i) && document.cover_i > 0
        ? document.cover_i
        : null;

    return {
        key: document.key,
        title,
        authors,
        firstPublishYear,
        coverId,
        url: `https://openlibrary.org${document.key}`,
        coverUrl: coverId
            ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg?default=false`
            : null
    };
}

async function searchOpenLibrary(query, { fetchImpl = globalThis.fetch } = {}) {
    const normalizedQuery = query.trim().replace(/\s+/g, ' ');
    const cacheKey = normalizedQuery.toLocaleLowerCase();
    const cached = cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.result;
    if (cached) cache.delete(cacheKey);

    const params = new URLSearchParams({
        q: normalizedQuery,
        fields: 'key,title,author_name,first_publish_year,cover_i',
        limit: String(RESULT_LIMIT),
        page: '1'
    });

    let response;
    try {
        response = await fetchImpl(`${API_URL}?${params}`, {
            headers: {
                Accept: 'application/json',
                'User-Agent': 'TheAttic/1.0 (book inspiration search)'
            },
            signal: AbortSignal.timeout(7000)
        });
    } catch (error) {
        if (error.name === 'TimeoutError' || error.name === 'AbortError') throw error;
        throw new OpenLibraryError('Не удалось связаться с Open Library.');
    }

    if (!response.ok) {
        throw new OpenLibraryError(`Open Library вернула ошибку ${response.status}.`);
    }

    let payload;
    try {
        payload = await response.json();
    } catch {
        throw new OpenLibraryError('Open Library вернула некорректный ответ.');
    }
    if (!payload || !Array.isArray(payload.docs)) {
        throw new OpenLibraryError('Open Library вернула данные в неожиданном формате.');
    }

    const books = payload.docs.map(normalizeBook).filter(Boolean);
    const result = {
        total: Number.isSafeInteger(payload.numFound) ? payload.numFound : books.length,
        books
    };
    if (cache.size >= CACHE_MAX_ENTRIES) {
        cache.delete(cache.keys().next().value);
    }
    cache.set(cacheKey, { result, expiresAt: Date.now() + CACHE_TTL_MS });
    return result;
}

module.exports = { OpenLibraryError, searchOpenLibrary };
