const isLoopbackAddress = (address = '') => {
    const normalized = address.toLowerCase();
    return normalized === '::1' ||
        normalized.startsWith('127.') ||
        normalized.startsWith('::ffff:127.');
};

const isLocalDemoRequest = (req) => process.env.NODE_ENV !== 'production' &&
    isLoopbackAddress(req.socket && req.socket.remoteAddress);

const localDemoOnly = (req, res, next) => {
    const origin = req.get('origin');
    if (!isLocalDemoRequest(req)) {
        return res.status(403).send('Эта операция доступна только в локальном режиме разработки.');
    }

    if (origin) {
        let originUrl;
        try {
            originUrl = new URL(origin);
        } catch {
            return res.status(403).send('Запрос отклонён: некорректный Origin.');
        }

        if (originUrl.host !== req.get('host')) {
            return res.status(403).send('Запрос отклонён: разрешены только запросы с этого сайта.');
        }
    }

    return next();
};

module.exports = { isLocalDemoRequest, localDemoOnly };
