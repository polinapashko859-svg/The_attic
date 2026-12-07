const { OpenLibraryError, searchOpenLibrary } = require('../utils/openLibrary');

exports.searchBooks = async (req, res, next) => {
    const query = req.query.q;
    if (typeof query !== 'string' || query.trim().length < 2 || query.trim().length > 80) {
        return res.status(400).json({
            error: 'Поисковый запрос должен содержать от 2 до 80 символов.'
        });
    }

    try {
        const result = await searchOpenLibrary(query);
        res.json({ query: query.trim(), ...result });
    } catch (error) {
        if (error.name === 'TimeoutError' || error.name === 'AbortError') {
            return res.status(504).json({ error: 'Open Library не ответила вовремя. Попробуйте ещё раз.' });
        }
        if (error instanceof OpenLibraryError) {
            return res.status(502).json({ error: 'Сервис Open Library сейчас недоступен.' });
        }
        next(error);
    }
};
